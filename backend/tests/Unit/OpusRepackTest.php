<?php

namespace Tests\Unit;

use App\Support\OpusRepack;
use PHPUnit\Framework\TestCase;

class OpusRepackTest extends TestCase
{
    private function fixture(): string
    {
        return (string) file_get_contents(__DIR__.'/../fixtures/tone-code0.ogg');
    }

    /** @return array<int, string> the audio packets of an ogg/opus file */
    private function audioPackets(string $ogg): array
    {
        $packets = [];
        $current = '';
        $offset = 0;

        while ($offset + 27 <= strlen($ogg)) {
            $this->assertSame('OggS', substr($ogg, $offset, 4));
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

        return array_slice($packets, 2);
    }

    public function test_one_frame_packets_become_six_frame_packets(): void
    {
        $in = $this->fixture();
        $before = $this->audioPackets($in);
        $after = $this->audioPackets(OpusRepack::toCode3($in));

        foreach ($before as $packet) {
            $this->assertSame(0, ord($packet[0]) & 3, 'the fixture is plain one-frame packets');
        }

        $this->assertSame((int) ceil(count($before) / 6), count($after));

        foreach ($after as $packet) {
            $this->assertSame(3, ord($packet[0]) & 3);
            $this->assertLessThanOrEqual(6, ord($packet[1]) & 0x3F);
        }

        // Same frames, in the same order, only regrouped.
        $frames = 0;
        foreach ($after as $packet) {
            $frames += ord($packet[1]) & 0x3F;
        }
        $this->assertSame(count($before), $frames);
    }

    public function test_every_page_checksum_is_valid(): void
    {
        $out = OpusRepack::toCode3($this->fixture());
        $offset = 0;

        while ($offset + 27 <= strlen($out)) {
            $segments = ord($out[$offset + 26]);
            $size = 27 + $segments;

            for ($s = 0; $s < $segments; $s++) {
                $size += ord($out[$offset + 27 + $s]);
            }

            $page = substr($out, $offset, $size);
            $stored = unpack('V', substr($page, 22, 4))[1];
            $zeroed = substr($page, 0, 22)."\0\0\0\0".substr($page, 26);

            $this->assertSame($stored, $this->crc($zeroed));
            $offset += $size;
        }

        $this->assertSame(strlen($out), $offset);
    }

    public function test_regrouping_twice_changes_nothing(): void
    {
        $once = OpusRepack::toCode3($this->fixture());

        $this->assertSame($once, OpusRepack::toCode3($once));
    }

    public function test_anything_else_comes_back_untouched(): void
    {
        $this->assertSame('not an ogg file at all', OpusRepack::toCode3('not an ogg file at all'));
        $this->assertSame('', OpusRepack::toCode3(''));
    }

    private function crc(string $data): int
    {
        $crc = 0;

        for ($i = 0, $n = strlen($data); $i < $n; $i++) {
            $crc ^= ord($data[$i]) << 24;

            for ($b = 0; $b < 8; $b++) {
                $crc = ($crc & 0x80000000) ? (($crc << 1) ^ 0x04C11DB7) & 0xFFFFFFFF : ($crc << 1) & 0xFFFFFFFF;
            }
        }

        return $crc;
    }
}
