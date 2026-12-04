<?php

namespace App\Support;

/**
 * Packs the Opus frames of an ogg voice note into the shape WhatsApp's own
 * notes have.
 *
 * ffmpeg writes one 20 ms frame per Opus packet (TOC "code 0"). A voice
 * note recorded in WhatsApp itself carries six 20 ms frames in every packet
 * (TOC "code 3", 120 ms). The sound is the same, only the packet framing
 * differs, but a recipient who plays at 1.5x or 2x gets six times more
 * tiny packets to chew through and it breaks up. Regrouping the frames
 * leaves every decoded sample unchanged (checked bit for bit against
 * libopus) and gives the note the native shape.
 *
 * Anything this does not recognise comes back untouched.
 */
final class OpusRepack
{
    /** @var array<int, int>|null */
    private static ?array $crc = null;

    public static function toCode3(string $ogg, int $framesPerPacket = 6): string
    {
        if ($framesPerPacket < 1 || $framesPerPacket > 48 || strlen($ogg) < 27 || substr($ogg, 0, 4) !== 'OggS') {
            return $ogg;
        }

        $parsed = self::packets($ogg);

        if ($parsed === null) {
            return $ogg;
        }

        [$packets, $serial, $lastGranule] = $parsed;

        if (count($packets) < 3 || substr($packets[0], 0, 8) !== 'OpusHead' || strlen($packets[0]) < 12) {
            return $ogg;
        }

        $preSkip = unpack('v', substr($packets[0], 10, 2))[1];
        $audio = array_slice($packets, 2);

        // Only plain one-frame packets are regrouped; anything else stays as it is.
        foreach ($audio as $packet) {
            if ($packet === '' || (ord($packet[0]) & 0x03) !== 0) {
                return $ogg;
            }
        }

        $out = self::page(0x02, 0, $serial, 0, $packets[0]).self::page(0x00, 0, $serial, 1, $packets[1]);
        $seq = 2;
        $done = 0;
        $count = count($audio);
        $i = 0;

        while ($i < $count) {
            // Frames in one packet must share a configuration.
            $config = ord($audio[$i][0]) >> 2;
            $group = [];

            while ($i < $count && count($group) < $framesPerPacket && (ord($audio[$i][0]) >> 2) === $config) {
                $group[] = substr($audio[$i], 1);
                $done += self::samples(ord($audio[$i][0]) >> 3);
                $i++;
            }

            $packet = chr((($config << 2) | 3) & 0xFF).chr(0x80 | count($group));

            for ($k = 0; $k < count($group) - 1; $k++) {
                $packet .= self::frameLength(strlen($group[$k]));
            }

            $packet .= implode('', $group);

            // The last page ends where the original did, so no length is gained or lost.
            $granule = $i >= $count && $lastGranule > 0 ? $lastGranule : $preSkip + $done;
            $out .= self::page($i >= $count ? 0x04 : 0x00, $granule, $serial, $seq, $packet);
            $seq++;
        }

        return $out;
    }

    /**
     * @return array{0: array<int, string>, 1: int, 2: int}|null packets, stream serial, granule of the last page
     */
    private static function packets(string $ogg): ?array
    {
        $packets = [];
        $current = '';
        $offset = 0;
        $length = strlen($ogg);
        $serial = 0;
        $last = 0;

        while ($offset + 27 <= $length) {
            if (substr($ogg, $offset, 4) !== 'OggS') {
                return null;
            }

            $serial = unpack('V', substr($ogg, $offset + 14, 4))[1];
            $last = unpack('P', substr($ogg, $offset + 6, 8))[1];
            $segments = ord($ogg[$offset + 26]);
            $data = $offset + 27 + $segments;

            for ($s = 0; $s < $segments; $s++) {
                $size = ord($ogg[$offset + 27 + $s]);
                $current .= substr($ogg, $data, $size);
                $data += $size;

                if ($size < 255) {
                    $packets[] = $current;
                    $current = '';
                }
            }

            $offset = $data;
        }

        if ($current !== '') {
            return null;
        }

        return [$packets, $serial, max(0, $last)];
    }

    /** One ogg page holding one whole packet. */
    private static function page(int $type, int $granule, int $serial, int $seq, string $packet): string
    {
        $lacing = '';
        $rest = strlen($packet);

        while ($rest >= 255) {
            $lacing .= chr(255);
            $rest -= 255;
        }

        $lacing .= chr($rest);

        $page = 'OggS'.chr(0).chr($type).pack('P', $granule).pack('V', $serial).pack('V', $seq)
            .pack('V', 0).chr(strlen($lacing)).$lacing.$packet;

        return substr($page, 0, 22).pack('V', self::checksum($page)).substr($page, 26);
    }

    /** How long a frame is, in the one or two bytes Opus uses for it (RFC 6716, 3.2.1). */
    private static function frameLength(int $size): string
    {
        if ($size < 252) {
            return chr($size);
        }

        $first = 252 + ($size % 4);

        return chr($first).chr(intdiv($size - $first, 4));
    }

    /** Length of a frame in 48 kHz samples, from its TOC configuration (RFC 6716, 3.1). */
    private static function samples(int $config): int
    {
        $c = $config & 0x1F;

        if ($c < 12) {
            $ms = [10, 20, 40, 60][$c % 4];
        } elseif ($c < 16) {
            $ms = $c % 2 === 0 ? 10 : 20;
        } else {
            $ms = [2.5, 5, 10, 20][$c % 4];
        }

        return (int) round($ms * 48);
    }

    /** The ogg page checksum: CRC-32 with polynomial 0x04C11DB7, no reflection, zero start. */
    private static function checksum(string $page): int
    {
        if (self::$crc === null) {
            self::$crc = [];

            for ($i = 0; $i < 256; $i++) {
                $r = $i << 24;

                for ($j = 0; $j < 8; $j++) {
                    $r = ($r & 0x80000000) ? ((($r << 1) & 0xFFFFFFFF) ^ 0x04C11DB7) : (($r << 1) & 0xFFFFFFFF);
                }

                self::$crc[$i] = $r;
            }
        }

        $crc = 0;
        $length = strlen($page);

        for ($i = 0; $i < $length; $i++) {
            $crc = (($crc << 8) & 0xFFFFFFFF) ^ self::$crc[(($crc >> 24) & 0xFF) ^ ord($page[$i])];
        }

        return $crc;
    }
}
