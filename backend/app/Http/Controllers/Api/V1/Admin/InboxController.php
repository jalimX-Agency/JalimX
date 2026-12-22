<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\WhatsAppContact;
use App\Models\WhatsAppMessage;
use App\Models\WhatsAppQuickReply;
use App\Services\WhatsAppClient;
use App\Services\WhatsAppInbox;
use App\Support\InboxPulse;
use App\Support\WhatsAppSettings;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * The inbox: every conversation on the agency's WhatsApp number, read
 * and answered from the dashboard.
 */
class InboxController extends Controller
{
    /** Meta wants the codec in the type: plain audio/ogg is refused. */
    private const OGG_OPUS = 'audio/ogg; codecs=opus';

    /** Files a reply may carry: what a client can open, nothing that runs. */
    private const REPLY_MIMES = 'pdf,jpg,jpeg,png,webp,doc,docx,xls,xlsx,zip,ogg,oga,opus,mp3,mpga,m4a,mp4,aac,amr,webm';

    public function index(Request $request): JsonResponse
    {
        $scoped = fn () => \App\Support\ClientScope::apply(WhatsAppContact::query(), $request->user(), 'client_id', 'inbox.unlinked', 'whatsapp');

        $contacts = $scoped()
            ->whereNotNull('last_message_at')
            ->with('client:id,name', 'latestMessage')
            ->orderByDesc('last_message_at')
            ->limit(300)
            ->get();

        return response()->json([
            'data' => $contacts->map(fn (WhatsAppContact $c) => $this->contact($c))->values(),
            'unread' => (int) $scoped()->sum('unread'),
        ]);
    }

    /**
     * Whether anything happened, for every page to ask every few seconds:
     * read from the cache, never the database. See InboxPulse.
     */
    public function pulse(Request $request): JsonResponse
    {
        $pulse = InboxPulse::current();

        // Someone limited to their clients counts only their conversations.
        // The version stays shared: it only says "something changed, look".
        if (\App\Support\ClientScope::limited($request->user())) {
            $mine = fn () => \App\Support\ClientScope::apply(
                WhatsAppContact::query(), $request->user(), 'client_id', 'inbox.unlinked'
            );
            $pulse['unread'] = (int) $mine()->sum('unread');
            $pulse['conversations'] = InboxPulse::waiting($mine());
        }

        return response()->json(['data' => $pulse]);
    }

    /**
     * One conversation. With ?after=, only what is newer than that message
     * — the page asks every few seconds and should not get the whole
     * thread each time. Opening it marks it read, here and on their phone.
     */
    public function show(Request $request, WhatsAppContact $contact): JsonResponse
    {
        $after = (int) $request->query('after', 0);

        $messages = $contact->messages()
            ->when($after, fn ($q) => $q->where('id', '>', $after))
            ->orderByDesc('sent_at')
            ->orderByDesc('id')
            ->limit($after ? 100 : 300)
            ->get()
            ->reverse()
            ->values();

        if ($contact->unread > 0) {
            $contact->forceFill(['unread' => 0])->save();
            InboxPulse::bump();
            $this->blueTicks($contact);
        }

        return response()->json([
            'data' => [
                'contact' => $this->contact($contact->load('client:id,name', 'latestMessage')),
                'messages' => $messages->map(fn (WhatsAppMessage $m) => $this->message($m)),
            ],
        ]);
    }

    /** A free reply: text, a file, or both — only inside the 24-hour window. */
    public function reply(Request $request, WhatsAppContact $contact): JsonResponse
    {
        $data = $request->validate([
            'text' => ['nullable', 'string', 'max:4096'],
            'file' => ['nullable', 'file', 'max:16384', 'mimes:'.self::REPLY_MIMES],
        ]);

        $text = trim((string) ($data['text'] ?? ''));
        $file = $request->file('file');

        if ($text === '' && ! $file) {
            throw ValidationException::withMessages(['text' => 'Write something, or add a file.']);
        }
        if (! $contact->canReply()) {
            throw ValidationException::withMessages([
                'text' => 'Their last message was more than 24 hours ago. WhatsApp only allows an approved template until they write again.',
            ]);
        }

        $client = WhatsAppClient::fromConfig();
        abort_unless($client->configured(), 409, 'WhatsApp is not connected on the server.');
        $inbox = new WhatsAppInbox($client);
        $sent = [];

        try {
            if ($file) {
                $bytes = $file->get();
                $name = $file->getClientOriginalName();
                $mime = (string) $file->getMimeType();

                // A voice note: WhatsApp wants ogg/opus, aac, mp3, m4a or amr.
                $ext = strtolower($file->getClientOriginalExtension());
                if (in_array($ext, ['ogg', 'oga', 'opus', 'mp3', 'mpga', 'm4a', 'aac', 'amr', 'webm'], true) || str_starts_with($mime, 'audio/')) {
                    [$bytes, $name, $mime] = $this->audioForWhatsApp($bytes, $name, $ext, $mime);
                }
                $mediaId = $client->uploadMedia($bytes, $name, $mime);
                // A file with a short text: the text rides as its caption.
                $caption = $text !== '' && mb_strlen($text) <= 1000 && ! str_starts_with($mime, 'audio/') ? $text : null;
                $wamid = $client->sendMedia($contact->wa_id, $mediaId, $mime, $name, $caption);

                $path = "whatsapp/{$contact->id}/".Str::uuid();
                Storage::disk('files')->put($path, Crypt::encryptString($bytes));

                $kind = str_starts_with($mime, 'image/') ? 'image' : (str_starts_with($mime, 'audio/') ? 'audio' : 'document');
                $sent[] = $inbox->recordOutgoing($contact->wa_id, $wamid, $kind, $caption, 'reply', [
                    'media_path' => $path, 'media_mime' => $mime, 'media_name' => $name, 'media_size' => strlen($bytes),
                ]);
                if ($caption !== null) {
                    $text = '';
                }
            }

            if ($text !== '') {
                $wamid = $client->sendText($contact->wa_id, $text);
                $sent[] = $inbox->recordOutgoing($contact->wa_id, $wamid, 'text', $text, 'reply');
            }
        } catch (\RuntimeException $e) {
            report($e);

            return response()->json(['message' => Str::limit($e->getMessage(), 300)], 502);
        }

        return response()->json(['data' => collect($sent)->map(fn ($m) => $this->message($m))->values()], 201);
    }


    /**
     * Every message that mentions the words, newest first, for the one
     * search box over all conversations.
     */
    public function search(Request $request): JsonResponse
    {
        $q = trim((string) $request->query('q', ''));
        if (mb_strlen($q) < 2) {
            return response()->json(['data' => []]);
        }

        // Lower-cased on both sides: Postgres LIKE is case-sensitive, MySQL's is not.
        // '!' is the escape character: portable, unlike a backslash, which
        // MySQL and Postgres assume by default but SQLite does not.
        $like = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $q).'%';

        $hits = WhatsAppMessage::query()
            ->whereHas('contact', fn ($c) => \App\Support\ClientScope::apply($c, $request->user(), 'client_id', 'inbox.unlinked', 'whatsapp'))
            ->whereRaw("lower(body) like ? escape '!'", [mb_strtolower($like)])
            ->with('contact:id,name,wa_id,client_id', 'contact.client:id,name')
            ->orderByDesc('sent_at')
            ->limit(40)
            ->get();

        return response()->json(['data' => $hits->map(fn (WhatsAppMessage $m) => [
            'message_id' => $m->id,
            'contact_id' => $m->contact_id,
            'who' => $m->contact?->client?->name ?? $m->contact?->name ?? '+'.$m->contact?->wa_id,
            'direction' => $m->direction,
            'body' => Str::limit((string) $m->body, 400),
            'sent_at' => $m->sent_at?->toIso8601String(),
        ])->values()]);
    }

    /** Flag a conversation to answer later, or clear the flag. */
    public function followUp(Request $request, WhatsAppContact $contact): JsonResponse
    {
        $data = $request->validate(['on' => ['required', 'boolean']]);
        $contact->forceFill(['follow_up_at' => $data['on'] ? now() : null])->save();
        InboxPulse::bump();

        return response()->json(['data' => $this->contact($contact->load('client:id,name', 'latestMessage'))]);
    }

    /**
     * "Done" means answered for now: the conversation leaves the working
     * list, but nothing is closed or deleted — a new message from them
     * brings it straight back (see WhatsAppInbox::receive).
     */
    public function done(Request $request, WhatsAppContact $contact): JsonResponse
    {
        $data = $request->validate(['on' => ['required', 'boolean']]);
        $contact->forceFill(['resolved_at' => $data['on'] ? now() : null])->save();
        InboxPulse::bump();

        return response()->json(['data' => $this->contact($contact->load('client:id,name', 'latestMessage'))]);
    }

    /**
     * "Later" hides the conversation until a time — tomorrow morning by
     * default. When the time passes it simply shows again.
     */
    public function later(Request $request, WhatsAppContact $contact): JsonResponse
    {
        $data = $request->validate(['until' => ['nullable', 'date']]);
        $contact->forceFill(['later_until' => $data['until'] ?? null])->save();
        InboxPulse::bump();

        return response()->json(['data' => $this->contact($contact->load('client:id,name', 'latestMessage'))]);
    }

    /** Pinned conversations stay on top of the list. */
    public function pin(Request $request, WhatsAppContact $contact): JsonResponse
    {
        $data = $request->validate(['on' => ['required', 'boolean']]);
        $contact->forceFill(['pinned_at' => $data['on'] ? now() : null])->save();
        InboxPulse::bump();

        return response()->json(['data' => $this->contact($contact->load('client:id,name', 'latestMessage'))]);
    }

    /**
     * The conversation's picture, uploaded in the dashboard. WhatsApp's
     * Cloud API exposes no way to read a contact's profile photo, so this
     * is a picture the agency chooses itself, stored encrypted like
     * message media and served through the session-checked web route.
     */
    public function avatar(Request $request, WhatsAppContact $contact): JsonResponse
    {
        abort_unless(\App\Support\ClientScope::allowsArea($request->user(), $contact->client_id, 'whatsapp', 1, 'inbox.unlinked'), 404);
        $request->validate(['photo' => ['required', 'image', 'mimes:jpeg,png,webp', 'max:5120']]);

        $path = 'whatsapp-avatars/'.$contact->id.'-'.Str::random(8);
        Storage::disk('files')->put($path, Crypt::encryptString($request->file('photo')->get()));
        if ($contact->avatar_path) {
            Storage::disk('files')->delete($contact->avatar_path);
        }
        $contact->forceFill(['avatar_path' => $path])->save();

        return response()->json(['data' => $this->contact($contact->load('client:id,name', 'latestMessage'))]);
    }

    /**
     * The conversation's picture, decrypted and handed over. Followed as
     * an <img>, so it lives on the web routes and checks the session
     * itself, like message media.
     */
    public function avatarImage(WhatsAppContact $contact): Response
    {
        $viewer = Auth::guard('web')->user();
        abort_unless($viewer && $viewer->is_active && $viewer->can('inbox.view'), 403);
        abort_unless(\App\Support\ClientScope::allowsArea($viewer, $contact->client_id, 'whatsapp', 1, 'inbox.unlinked'), 404);
        abort_unless($contact->avatar_path, 404);

        try {
            $stored = Storage::disk('files')->get($contact->avatar_path);
        } catch (Throwable) {
            $stored = null;
        }
        abort_if($stored === null, 404);

        $bytes = Crypt::decryptString($stored);
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->buffer($bytes) ?: 'image/jpeg';

        return response($bytes, 200, [
            'Content-Type' => $mime,
            'Content-Disposition' => 'inline; filename="avatar-'.$contact->id.'"',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; img-src 'self'",
            'Cache-Control' => 'private, no-store',
        ]);
    }

    /**
     * An internal note: written into the thread for the team, never sent
     * to WhatsApp. It is a message row like any other, typed "note", so
     * it keeps its place in the conversation's history.
     */
    public function note(Request $request, WhatsAppContact $contact): JsonResponse
    {
        $data = $request->validate(['text' => ['required', 'string', 'max:4096']]);

        $now = now();
        $message = WhatsAppMessage::create([
            'contact_id' => $contact->id,
            'direction' => 'out',
            'type' => 'note',
            'body' => trim($data['text']),
            'status' => 'internal',
            'source' => 'note',
            'sent_at' => $now,
        ]);
        $contact->forceFill(['last_message_at' => max($contact->last_message_at ?? $now, $now)])->save();
        InboxPulse::bump();

        return response()->json(['data' => [$this->message($message)]], 201);
    }

    public function quickReplies(): JsonResponse
    {
        return response()->json(['data' => WhatsAppQuickReply::orderBy('shortcut')->get(['id', 'shortcut', 'body'])]);
    }

    public function saveQuickReply(Request $request): JsonResponse
    {
        $data = $request->validate([
            'shortcut' => ['required', 'string', 'max:32', 'regex:/^[a-z0-9_-]+$/i'],
            'body' => ['required', 'string', 'max:1000'],
        ]);
        $data['shortcut'] = strtolower($data['shortcut']);

        $reply = WhatsAppQuickReply::updateOrCreate(['shortcut' => $data['shortcut']], ['body' => $data['body']]);

        return response()->json(['data' => $reply->only('id', 'shortcut', 'body')], 201);
    }

    public function deleteQuickReply(WhatsAppQuickReply $quickReply): Response
    {
        $quickReply->delete();

        return response()->noContent();
    }

    /**
     * WhatsApp accepts ogg (opus only, typed audio/ogg; codecs=opus), aac, mp3, m4a and amr, and it
     * checks the real bytes, not the label. A browser recording is not
     * that: Chrome makes webm, and its mp4 is a fragmented stream that
     * Meta reads as application/octet-stream. So a recording is always
     * re-encoded to ogg/opus with ffmpeg, which is also what shows as a
     * voice-note bubble. A plain mp3/aac/amr file passes through as it is.
     *
     * @return array{0: string, 1: string, 2: string}
     */
    private function audioForWhatsApp(string $bytes, string $name, string $ext, string $mime): array
    {
        $base = pathinfo($name, PATHINFO_FILENAME) ?: 'voice-note';
        $isOgg = in_array($ext, ['ogg', 'oga', 'opus'], true) || str_contains($mime, 'ogg');
        $needsConversion = $isOgg || $ext === 'webm' || str_contains($mime, 'webm') || in_array($ext, ['m4a', 'mp4'], true) || str_contains($mime, 'mp4');

        if ($needsConversion) {
            $converted = $this->toOggOpus($bytes);
            if ($converted !== null) {
                return [$converted, $base.'.ogg', self::OGG_OPUS];
            }
            // No ffmpeg here: a clean m4a file may still be accepted as it is,
            // but a recording never is, so say so rather than let Meta refuse it.
            if ($ext === 'webm' || str_contains($mime, 'webm') || $ext === 'mp4' || str_contains($mime, 'mp4')) {
                throw ValidationException::withMessages(['file' => 'This recording could not be converted for WhatsApp. Record again, or attach an mp3, m4a or ogg file.']);
            }
        }

        if ($isOgg) {
            return [$bytes, $base.'.ogg', self::OGG_OPUS];
        }

        $mime = match ($ext) {
            'mp3', 'mpga' => 'audio/mpeg',
            'm4a', 'mp4' => 'audio/mp4',
            'aac' => 'audio/aac',
            'amr' => 'audio/amr',
            default => $mime,
        };

        return [$bytes, $name, $mime];
    }

    /** Re-encode any audio to mono 16 kHz ogg/opus, the shape of a phone's own voice note. Null when ffmpeg is missing or fails. */
    private function toOggOpus(string $bytes): ?string
    {
        $in = tempnam(sys_get_temp_dir(), 'vn');
        $out = tempnam(sys_get_temp_dir(), 'vn');
        file_put_contents($in, $bytes);
        $code = 1;
        @exec('ffmpeg -y -loglevel error -i '.escapeshellarg($in).' -vn -map_metadata -1 -fflags +bitexact -ac 1 -ar 16000 -c:a libopus -b:a 24k -vbr on -frame_duration 20 -application voip -avoid_negative_ts make_zero -f ogg '.escapeshellarg($out).' 2>&1', $log, $code);
        $ok = $code === 0 && is_file($out) && filesize($out) > 0;
        // Same sound, packed the way WhatsApp's own notes are, so 1.5x and 2x playback stays smooth.
        $converted = $ok ? \App\Support\OpusRepack::toCode3((string) file_get_contents($out)) : null;
        @unlink($in);
        @unlink($out);

        return $converted;
    }

    /** Who this number belongs to, when the dashboard knows better than its phone. */
    public function link(Request $request, WhatsAppContact $contact): JsonResponse
    {
        $data = $request->validate(['client_id' => ['nullable', 'integer', 'exists:clients,id']]);

        // Only to a client this person may reach, and only unlinked by someone allowed to see unlinked ones.
        abort_unless(\App\Support\ClientScope::allowsArea($request->user(), $data['client_id'] ?? null, 'whatsapp', 3, 'inbox.unlinked'), 404);

        $contact->forceFill(['client_id' => $data['client_id']])->save();
        InboxPulse::bump();

        return response()->json(['data' => $this->contact($contact->load('client:id,name', 'latestMessage'))]);
    }

    /**
     * A file from a conversation, decrypted and handed over. Followed as a
     * link or an <img>, so it lives on the web routes and checks the
     * session itself, like attachments.
     */
    public function media(Request $request, WhatsAppMessage $message): Response
    {
        $viewer = Auth::guard('web')->user();
        abort_unless($viewer && $viewer->is_active && $viewer->can('inbox.view'), 403);
        abort_unless(\App\Support\ClientScope::allowsArea($viewer, $message->contact?->client_id, 'whatsapp', 1, 'inbox.unlinked'), 404);
        abort_unless($message->media_path, 404);

        try {
            $stored = Storage::disk('files')->get($message->media_path);
        } catch (Throwable) {
            $stored = null;
        }
        abort_if($stored === null, 404);

        $mime = $message->media_mime ?: 'application/octet-stream';

        // iOS Safari cannot decode ogg/opus voice notes; it asks for an AAC
        // copy instead, transcoded once and kept next to the original.
        if ($request->query('format') === 'aac' && str_starts_with($mime, 'audio/ogg')) {
            return $this->mediaAac($request, $message, $stored);
        }

        // Pictures, sound and video are shown in the page; anything else is
        // a download, never rendered.
        $inline = preg_match('#^(image/(jpeg|png|webp|gif)|audio/|video/)#', $mime) === 1;
        $name = str_replace('"', '', $message->media_name ?: "whatsapp-{$message->id}");

        return $this->ranged($request, Crypt::decryptString($stored), [
            'Content-Type' => $inline ? $mime : 'application/octet-stream',
            'Content-Disposition' => ($inline ? 'inline' : 'attachment').'; filename="'.$name.'"',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; img-src 'self'; media-src 'self'",
            'Cache-Control' => 'private, no-store',
        ]);
    }

    /**
     * Stored bytes with byte-range support. Safari's media stack probes
     * every audio file with a Range header and refuses to play a plain 200,
     * which is why voice notes stayed silent on the iPhone while the wave
     * (a plain fetch) already worked.
     *
     * @param  array<string, string>  $headers
     */
    private function ranged(Request $request, string $bytes, array $headers): Response
    {
        $size = strlen($bytes);
        $headers = array_merge($headers, ['Accept-Ranges' => 'bytes']);

        if (preg_match('/^bytes=(\d*)-(\d*)$/', (string) $request->header('Range'), $m) === 1) {
            if ($m[1] === '' && $m[2] !== '') {
                // Suffix range: the last N bytes.
                $start = max(0, $size - (int) $m[2]);
                $end = $size - 1;
            } else {
                $start = (int) $m[1];
                $end = $m[2] === '' ? $size - 1 : min((int) $m[2], $size - 1);
            }
            if ($start < $size && $start <= $end) {
                $slice = substr($bytes, $start, $end - $start + 1);

                return response($slice, 206, array_merge($headers, [
                    'Content-Range' => "bytes {$start}-{$end}/{$size}",
                    'Content-Length' => (string) strlen($slice),
                ]));
            }

            return response('', 416, ['Content-Range' => "bytes */{$size}"]);
        }

        return response($bytes, 200, array_merge($headers, [
            'Content-Length' => (string) $size,
        ]));
    }

    /**
     * The same voice note as AAC in an m4a, for browsers without ogg/opus
     * (iOS Safari). Transcoded with ffmpeg on first ask, stored encrypted
     * like the original, and served from that copy from then on.
     */
    private function mediaAac(Request $request, WhatsAppMessage $message, string $stored): Response
    {
        $cachePath = $message->media_path.'-aac';

        try {
            $cached = Storage::disk('files')->get($cachePath);
        } catch (Throwable) {
            $cached = null;
        }

        if ($cached === null) {
            $in = tempnam(sys_get_temp_dir(), 'jx-voice-');
            $out = $in.'.m4a';
            abort_if($in === false, 500);
            file_put_contents($in, Crypt::decryptString($stored));

            $cmd = implode(' ', [
                'ffmpeg', '-y', '-v', 'error',
                '-i', escapeshellarg($in),
                '-c:a', 'aac', '-b:a', '64k',
                '-movflags', '+faststart',
                escapeshellarg($out), '2>&1',
            ]);
            exec($cmd, $lines, $code);
            $bytes = $code === 0 ? @file_get_contents($out) : false;
            @unlink($in);
            @unlink($out);
            abort_if($bytes === false, 502);

            $cached = Crypt::encryptString($bytes);
            Storage::disk('files')->put($cachePath, $cached);
        }

        return $this->ranged($request, Crypt::decryptString($cached), [
            'Content-Type' => 'audio/mp4',
            'Content-Disposition' => 'inline; filename="whatsapp-'.$message->id.'.m4a"',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; media-src 'self'",
            'Cache-Control' => 'private, no-store',
        ]);
    }

    /** Tells their phone the latest message was read. Best effort. */
    private function blueTicks(WhatsAppContact $contact): void
    {
        $last = $contact->messages()->where('direction', 'in')->latest('sent_at')->value('wamid');
        if (! $last) {
            return;
        }

        try {
            WhatsAppClient::fromConfig()->markRead($last);
        } catch (Throwable $e) {
            report($e);
        }
    }

    /** @return array<string, mixed> */
    private function contact(WhatsAppContact $c): array
    {
        $last = $c->latestMessage;

        return [
            'id' => $c->id,
            'wa_id' => $c->wa_id,
            'name' => $c->name,
            'avatar_url' => $c->avatar_path ? url('/whatsapp/avatar/'.$c->id) : null,
            'client' => $c->client ? ['id' => $c->client->id, 'name' => (string) $c->client->name] : null,
            // The agency's own number: where the reminders go.
            'is_self' => $c->wa_id === WhatsAppSettings::recipient(),
            'unread' => (int) $c->unread,
            'follow_up' => $c->follow_up_at?->toIso8601String(),
            'resolved' => $c->resolved_at?->toIso8601String(),
            'later_until' => $c->later_until?->toIso8601String(),
            'pinned' => (bool) $c->pinned_at,
            'last_message_at' => $c->last_message_at?->toIso8601String(),
            'reply_until' => $c->canReply() ? $c->replyWindowEndsAt()->toIso8601String() : null,
            'last' => $last ? [
                'direction' => $last->direction,
                'type' => $last->type,
                'body' => $last->body ? Str::limit($last->body, 90) : null,
                'status' => $last->status,
            ] : null,
        ];
    }

    /** @return array<string, mixed> */
    private function message(WhatsAppMessage $m): array
    {
        return [
            'id' => $m->id,
            'wamid' => $m->wamid,
            'direction' => $m->direction,
            'type' => $m->type,
            'body' => $m->body,
            'media' => $m->media_path || $m->media_name ? [
                'available' => (bool) $m->media_path,
                'mime' => $m->media_mime,
                'name' => $m->media_name,
                'size' => $m->media_size,
            ] : null,
            'extra' => $m->extra,
            'status' => $m->status,
            'error' => $m->error,
            'context_wamid' => $m->context_wamid,
            'source' => $m->source,
            'document_id' => $m->document_id,
            'sent_at' => $m->sent_at?->toIso8601String(),
        ];
    }
}
