<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\User;
use App\Models\WhatsAppContact;
use App\Models\WhatsAppMessage;
use App\Models\WhatsAppQuickReply;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/** Inbox search, follow-up flag, quick replies and voice notes. All WhatsApp calls are faked. */
class InboxFeaturesTest extends TestCase
{
    use RefreshDatabase;

    private function contact(array $extra = []): WhatsAppContact
    {
        return WhatsAppContact::create(['wa_id' => '2126'.random_int(10000000, 99999999), 'last_message_at' => now(), 'last_inbound_at' => now(), ...$extra]);
    }

    private function msg(WhatsAppContact $c, string $body, string $dir = 'in'): WhatsAppMessage
    {
        return WhatsAppMessage::create(['contact_id' => $c->id, 'wamid' => 'w'.uniqid(), 'direction' => $dir, 'type' => 'text', 'body' => $body, 'status' => 'received', 'sent_at' => now()]);
    }

    public function test_the_migration_adds_the_flag_column_and_the_quick_replies_table(): void
    {
        $this->assertTrue(Schema::hasColumn('whatsapp_contacts', 'follow_up_at'));
        $this->assertTrue(Schema::hasTable('whatsapp_quick_replies'));
    }

    public function test_search_finds_words_across_conversations_and_respects_scope(): void
    {
        $mine = Client::create(['name' => 'Villa Mine', 'country' => 'Morocco', 'currency' => 'MAD']);
        $other = Client::create(['name' => 'Camp Other', 'country' => 'Morocco', 'currency' => 'MAD']);
        $a = $this->contact(['client_id' => $mine->id]);
        $b = $this->contact(['client_id' => $other->id]);
        $this->msg($a, 'The price is 5000 MAD');
        $this->msg($b, 'Another price here');
        $this->msg($a, 'Hello 100% sure_thing');

        Sanctum::actingAs(User::factory()->owner()->create());
        $r = $this->getJson('/api/v1/admin/inbox/search?q=price')->assertOk();
        $this->assertCount(2, $r->json('data'));
        $this->assertCount(2, $this->getJson('/api/v1/admin/inbox/search?q=PRICE')->json('data'), 'case does not matter');
        $this->assertCount(0, $this->getJson('/api/v1/admin/inbox/search?q=p')->json('data'), 'one letter is too short');
        // LIKE wildcards are literal, not patterns.
        $this->assertCount(1, $this->getJson('/api/v1/admin/inbox/search?q='.urlencode('100%'))->json('data'));
        $this->assertCount(0, $this->getJson('/api/v1/admin/inbox/search?q='.urlencode('%%'))->json('data'));

        $role = Role::create(['name' => 'R', 'guard_name' => 'web']);
        $role->forceFill(['client_scope' => 'assigned'])->save();
        $role->syncPermissions(['inbox.view']);
        $u = User::factory()->create();
        $u->assignRole($role);
        $u->clients()->sync([$mine->id]);
        Sanctum::actingAs($u);
        $this->assertCount(1, $this->getJson('/api/v1/admin/inbox/search?q=price')->json('data'));

        // Without inbox.view: refused.
        $this->app['auth']->forgetGuards();
        Sanctum::actingAs(User::factory()->create());
        $this->getJson('/api/v1/admin/inbox/search?q=price')->assertForbidden();
    }

    public function test_follow_up_can_be_set_and_cleared(): void
    {
        Sanctum::actingAs(User::factory()->owner()->create());
        $c = $this->contact();
        $this->putJson("/api/v1/admin/inbox/{$c->id}/follow-up", ['on' => true])->assertOk();
        $this->assertNotNull($c->fresh()->follow_up_at);
        $this->getJson("/api/v1/admin/inbox/{$c->id}")->assertOk()->assertJsonPath('data.contact.follow_up', $c->fresh()->follow_up_at->toIso8601String());
        $this->putJson("/api/v1/admin/inbox/{$c->id}/follow-up", ['on' => false])->assertOk();
        $this->assertNull($c->fresh()->follow_up_at);
        $this->putJson("/api/v1/admin/inbox/{$c->id}/follow-up", [])->assertUnprocessable();
    }

    public function test_follow_up_is_refused_on_a_conversation_outside_their_clients(): void
    {
        $mine = Client::create(['name' => 'Villa Mine', 'country' => 'Morocco', 'currency' => 'MAD']);
        $other = Client::create(['name' => 'Camp Other', 'country' => 'Morocco', 'currency' => 'MAD']);
        $c = $this->contact(['client_id' => $other->id]);
        $role = Role::create(['name' => 'R', 'guard_name' => 'web']);
        $role->forceFill(['client_scope' => 'assigned'])->save();
        $role->syncPermissions(['inbox.view', 'inbox.reply']);
        $u = User::factory()->create();
        $u->assignRole($role);
        $u->clients()->sync([$mine->id]);
        Sanctum::actingAs($u);

        $this->putJson("/api/v1/admin/inbox/{$c->id}/follow-up", ['on' => true])->assertNotFound();
        $this->assertNull($c->fresh()->follow_up_at);
    }

    public function test_quick_replies_can_be_saved_listed_updated_and_deleted(): void
    {
        Sanctum::actingAs(User::factory()->owner()->create());
        $this->postJson('/api/v1/admin/inbox/quick-replies', ['shortcut' => 'Prices', 'body' => 'From 5000 MAD'])->assertCreated()->assertJsonPath('data.shortcut', 'prices');
        $this->postJson('/api/v1/admin/inbox/quick-replies', ['shortcut' => 'prices', 'body' => 'From 6000 MAD'])->assertCreated();
        $this->assertSame(1, WhatsAppQuickReply::count());
        $this->postJson('/api/v1/admin/inbox/quick-replies', ['shortcut' => 'bad one', 'body' => 'x'])->assertUnprocessable();
        $this->postJson('/api/v1/admin/inbox/quick-replies', ['shortcut' => 'ok', 'body' => ''])->assertUnprocessable();
        $list = $this->getJson('/api/v1/admin/inbox/quick-replies')->assertOk();
        $this->assertSame('From 6000 MAD', $list->json('data.0.body'));
        $id = $list->json('data.0.id');
        $this->deleteJson("/api/v1/admin/inbox/quick-replies/{$id}")->assertNoContent();
        $this->assertSame(0, WhatsAppQuickReply::count());
    }

    private function fakeWhatsApp(array &$seen): void
    {
        config(['services.whatsapp.token' => 't', 'services.whatsapp.phone_number_id' => '111', 'services.whatsapp.business_account_id' => '222']);
        Storage::fake('files');
        Http::fake(function (Request $req) use (&$seen) {
            $seen[] = $req;
            if (str_ends_with($req->url(), '/media')) {
                return Http::response(['id' => 'media-1']);
            }

            return Http::response(['messages' => [['id' => 'wamid.OUT'.count($seen)]]]);
        });
    }

    public function test_an_ogg_voice_note_is_sent_as_audio_without_caption(): void
    {
        $seen = [];
        $this->fakeWhatsApp($seen);
        Sanctum::actingAs(User::factory()->owner()->create());
        $c = $this->contact();

        $file = UploadedFile::fake()->createWithContent('note.ogg', 'OggS'.str_repeat("\0", 200));
        $res = $this->post("/api/v1/admin/inbox/{$c->id}/reply", ['file' => $file, 'text' => 'ignored caption'], ['Accept' => 'application/json']);
        $res->assertCreated()->assertJsonPath('data.0.type', 'audio');

        $send = collect($seen)->first(fn ($r) => str_ends_with($r->url(), '/messages'));
        $this->assertSame('audio', $send['type']);
        $this->assertSame('media-1', $send['audio']['id']);
        $this->assertTrue($send['audio']['voice'], 'ogg/opus goes as a real voice note');
        $this->assertArrayNotHasKey('caption', $send['audio']);
        $this->assertStringContainsString('audio/ogg; codecs=opus', collect($seen)->first(fn ($r) => str_ends_with($r->url(), '/media'))->body());
    }

    public function test_an_mp3_keeps_its_type_and_pdf_still_goes_as_a_document(): void
    {
        $seen = [];
        $this->fakeWhatsApp($seen);
        Sanctum::actingAs(User::factory()->owner()->create());
        $c = $this->contact();

        $this->post("/api/v1/admin/inbox/{$c->id}/reply", ['file' => UploadedFile::fake()->createWithContent('a.mp3', "ID3".str_repeat("\0", 200))], ['Accept' => 'application/json'])
            ->assertCreated()->assertJsonPath('data.0.type', 'audio');
        $this->post("/api/v1/admin/inbox/{$c->id}/reply", ['file' => UploadedFile::fake()->createWithContent('d.pdf', "%PDF-1.4\n%%EOF"), 'text' => 'here'], ['Accept' => 'application/json'])
            ->assertCreated()->assertJsonPath('data.0.type', 'document');
        $mp3 = collect($seen)->first(fn ($r) => str_ends_with($r->url(), '/messages') && $r['type'] === 'audio');
        $this->assertArrayNotHasKey('voice', $mp3['audio'], 'an mp3 stays a plain audio file');
        $docs = collect($seen)->filter(fn ($r) => str_ends_with($r->url(), '/messages') && $r['type'] === 'document');
        $this->assertSame('here', $docs->first()['document']['caption']);
    }

    public function test_a_webm_recording_is_repacked_to_ogg_with_ffmpeg(): void
    {
        $ff = trim((string) shell_exec('command -v ffmpeg'));
        if ($ff === '') {
            $this->markTestSkipped('ffmpeg is not on this machine.');
        }
        $webm = tempnam(sys_get_temp_dir(), 'fx').'.webm';
        exec('ffmpeg -y -loglevel error -f lavfi -i sine=frequency=440:duration=1 -c:a libopus '.escapeshellarg($webm).' 2>&1', $o, $code);
        if ($code !== 0) {
            $this->markTestSkipped('this ffmpeg has no opus encoder.');
        }

        $seen = [];
        $this->fakeWhatsApp($seen);
        Sanctum::actingAs(User::factory()->owner()->create());
        $c = $this->contact();
        $this->post("/api/v1/admin/inbox/{$c->id}/reply", ['file' => new UploadedFile($webm, 'voice-note.webm', 'audio/webm', null, true)], ['Accept' => 'application/json'])
            ->assertCreated()->assertJsonPath('data.0.type', 'audio');

        $upload = collect($seen)->first(fn ($r) => str_ends_with($r->url(), '/media'))->body();
        $this->assertStringContainsString('OggS', $upload);
        $this->assertStringContainsString('audio/ogg; codecs=opus', $upload);
        $this->assertStringContainsString('voice-note.ogg', $upload);
    }

    public function test_a_broken_webm_is_refused_cleanly_and_nothing_is_sent(): void
    {
        $seen = [];
        $this->fakeWhatsApp($seen);
        Sanctum::actingAs(User::factory()->owner()->create());
        $c = $this->contact();
        $this->post("/api/v1/admin/inbox/{$c->id}/reply", ['file' => UploadedFile::fake()->createWithContent('x.webm', 'not audio at all')], ['Accept' => 'application/json'])
            ->assertUnprocessable();
        $this->assertCount(0, $seen);
    }

    public function test_audio_is_refused_outside_the_24_hour_window(): void
    {
        $seen = [];
        $this->fakeWhatsApp($seen);
        Sanctum::actingAs(User::factory()->owner()->create());
        $c = $this->contact(['last_inbound_at' => now()->subHours(30)]);
        $this->post("/api/v1/admin/inbox/{$c->id}/reply", ['file' => UploadedFile::fake()->createWithContent('a.ogg', 'OggS'.str_repeat("\0", 50))], ['Accept' => 'application/json'])
            ->assertUnprocessable();
        $this->assertCount(0, $seen);
    }

    public function test_a_fragmented_mp4_recording_is_re_encoded_to_real_ogg_opus(): void
    {
        if (trim((string) shell_exec('command -v ffmpeg')) === '') {
            $this->markTestSkipped('ffmpeg is not on this machine.');
        }
        $mp4 = tempnam(sys_get_temp_dir(), 'fx').'.mp4';
        // The shape a browser MediaRecorder makes: fragmented mp4.
        exec('ffmpeg -y -loglevel error -f lavfi -i sine=frequency=440:duration=1 -c:a aac -movflags frag_keyframe+empty_moov+default_base_moof '.escapeshellarg($mp4).' 2>&1', $o, $code);
        if ($code !== 0) {
            $this->markTestSkipped('this ffmpeg cannot make the fixture.');
        }

        $seen = [];
        $this->fakeWhatsApp($seen);
        Sanctum::actingAs(User::factory()->owner()->create());
        $c = $this->contact();
        $this->post("/api/v1/admin/inbox/{$c->id}/reply", ['file' => new UploadedFile($mp4, 'voice-note.m4a', 'audio/mp4', null, true)], ['Accept' => 'application/json'])
            ->assertCreated()->assertJsonPath('data.0.type', 'audio');

        $upload = collect($seen)->first(fn ($r) => str_ends_with($r->url(), '/media'))->body();
        $this->assertStringContainsString('OggS', $upload);
        $this->assertStringContainsString('audio/ogg; codecs=opus', $upload);
        $this->assertStringNotContainsString('audio/mp4', $upload);
    }

    public function test_the_voice_flag_can_be_switched_off_by_config(): void
    {
        $seen = [];
        $this->fakeWhatsApp($seen);
        config(['services.whatsapp.voice_flag' => false]);
        Sanctum::actingAs(User::factory()->owner()->create());
        $c = $this->contact();
        $this->post("/api/v1/admin/inbox/{$c->id}/reply", ['file' => UploadedFile::fake()->createWithContent('n.ogg', 'OggS'.str_repeat("\0", 200))], ['Accept' => 'application/json'])->assertCreated();
        $send = collect($seen)->first(fn ($r) => str_ends_with($r->url(), '/messages'));
        $this->assertArrayNotHasKey('voice', $send['audio']);
    }

    public function test_media_is_served_with_byte_ranges_for_safari(): void
    {
        // Safari's media stack probes every audio file with a Range header
        // and refuses to play a plain 200; voice notes stayed silent on the
        // iPhone until this endpoint learned 206.
        Storage::fake('files');
        $bytes = random_bytes(100);
        Storage::disk('files')->put('wa/voice-1.ogg', \Illuminate\Support\Facades\Crypt::encryptString($bytes));
        $c = $this->contact();
        $m = WhatsAppMessage::create(['contact_id' => $c->id, 'wamid' => 'w'.uniqid(), 'direction' => 'in', 'type' => 'audio', 'media_path' => 'wa/voice-1.ogg', 'media_mime' => 'audio/ogg; codecs=opus', 'media_size' => 100, 'status' => 'received', 'sent_at' => now()]);
        $user = User::factory()->owner()->create();

        $full = $this->actingAs($user)->get('/whatsapp/media/'.$m->id);
        $full->assertOk()
            ->assertHeader('Accept-Ranges', 'bytes')
            ->assertHeader('Content-Length', '100');
        $this->assertSame($bytes, $full->getContent());

        $head = $this->actingAs($user)->get('/whatsapp/media/'.$m->id, ['Range' => 'bytes=0-1']);
        $head->assertStatus(206)
            ->assertHeader('Content-Range', 'bytes 0-1/100')
            ->assertHeader('Accept-Ranges', 'bytes');
        $this->assertSame(substr($bytes, 0, 2), $head->getContent());

        $tail = $this->actingAs($user)->get('/whatsapp/media/'.$m->id, ['Range' => 'bytes=90-']);
        $tail->assertStatus(206)->assertHeader('Content-Range', 'bytes 90-99/100');
        $this->assertSame(substr($bytes, 90), $tail->getContent());

        $suffix = $this->actingAs($user)->get('/whatsapp/media/'.$m->id, ['Range' => 'bytes=-10']);
        $suffix->assertStatus(206)->assertHeader('Content-Range', 'bytes 90-99/100');

        $this->actingAs($user)->get('/whatsapp/media/'.$m->id, ['Range' => 'bytes=200-'])
            ->assertStatus(416)
            ->assertHeader('Content-Range', 'bytes */100');
    }
}
