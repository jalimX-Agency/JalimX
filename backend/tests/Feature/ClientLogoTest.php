<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/** The picture beside a client's name: uploaded, borrowed from the case study, or none. */
class ClientLogoTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        config(['media-library.disk_name' => 'public']);
        Sanctum::actingAs(User::factory()->owner()->create());
    }

    private function client(string $name): Client
    {
        return Client::create(['name' => $name, 'country' => 'Morocco', 'currency' => 'MAD']);
    }

    public function test_a_logo_is_added_replaced_and_removed(): void
    {
        $client = $this->client('Riad Nour');
        $this->getJson('/api/v1/admin/clients/logos')->assertOk()->assertJsonCount(0, 'data');

        $url = $this->post("/api/v1/admin/clients/{$client->id}/logo", ['file' => UploadedFile::fake()->image('logo.png', 256, 85)], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('data.0.id', $client->id)
            ->assertJsonPath('data.0.own', true)
            ->json('data.0.url');

        $this->assertNotSame($url, $this->post("/api/v1/admin/clients/{$client->id}/logo", ['file' => UploadedFile::fake()->image('new.jpg', 40, 40)], ['Accept' => 'application/json'])->json('data.0.url'));
        $this->assertCount(1, $client->fresh()->getMedia('logo'));

        $this->deleteJson("/api/v1/admin/clients/{$client->id}/logo")->assertOk()->assertJsonCount(0, 'data');
        $this->assertSame([], Storage::disk('public')->allFiles());
    }

    public function test_only_pictures_are_taken(): void
    {
        $client = $this->client('Riad Nour');
        $svg = UploadedFile::fake()->createWithContent('logo.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

        $this->post("/api/v1/admin/clients/{$client->id}/logo", ['file' => $svg], ['Accept' => 'application/json'])
            ->assertStatus(422)
            ->assertJsonPath('errors.file.0', 'Use a PNG, JPG or WebP image.');

        $this->post("/api/v1/admin/clients/{$client->id}/logo", ['file' => UploadedFile::fake()->image('big.png', 1100, 20)], ['Accept' => 'application/json'])
            ->assertStatus(422);
    }

    public function test_the_case_study_logo_is_used_until_they_have_their_own(): void
    {
        $client = $this->client('Arabian Desert Home');
        $study = Project::create(['slug' => 'desert-home', 'client_name' => 'Arabian desert home', 'title' => ['en' => 'Site']]);
        $study->addMedia(UploadedFile::fake()->image('l.png', 50, 50))->toMediaCollection('logo');

        $this->getJson('/api/v1/admin/clients/logos')
            ->assertOk()
            ->assertJsonPath('data.0.id', $client->id)
            ->assertJsonPath('data.0.own', false)
            ->assertJsonPath('data.0.case_study', 'desert-home')
            ->assertJsonPath('data.0.url', $study->getFirstMedia('logo')->getFullUrl());
    }

    public function test_a_person_with_their_own_clients_gets_only_those(): void
    {
        $mine = $this->client('Mine');
        $other = $this->client('Other');
        foreach ([$mine, $other] as $c) {
            $c->addMedia(UploadedFile::fake()->image('l.png', 50, 50))->toMediaCollection('logo');
        }
        $role = Role::findOrCreate('helper', 'web');
        $role->forceFill(['client_scope' => 'assigned'])->save();
        $role->givePermissionTo('tasks.view');
        $user = User::factory()->create();
        $user->syncRoles([$role]);
        $user->clients()->attach($mine->id);
        Sanctum::actingAs($user->fresh());

        $this->getJson('/api/v1/admin/clients/logos')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $mine->id);
        $this->post("/api/v1/admin/clients/{$mine->id}/logo", ['file' => UploadedFile::fake()->image('l.png')], ['Accept' => 'application/json'])->assertForbidden();
    }
}
