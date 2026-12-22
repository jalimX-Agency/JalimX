<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\Engagement;
use App\Models\Project;
use App\Support\ClientScope;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * The small picture beside a client's name, everywhere in the dashboard.
 *
 * Read in one go rather than added to every answer that names a client: the
 * dashboard keeps the list and finds each logo by the client's id.
 */
class ClientLogoController extends Controller
{
    /**
     * The logo uploaded for the client, or else the one on their case study.
     * Only clients this person may reach. `case_study` is there for the first
     * logos, which are files of the site named after it.
     */
    public function index(Request $request): JsonResponse
    {
        $clients = ClientScope::apply(Client::query(), $request->user(), 'id')
            ->with(['media' => fn ($q) => $q->where('collection_name', 'logo')])
            ->get(['id', 'name']);

        $projects = Project::query()
            ->with(['media' => fn ($q) => $q->where('collection_name', 'logo')])
            ->ordered()
            ->get();
        $linked = Engagement::query()
            ->whereIn('client_id', $clients->modelKeys())
            ->whereNotNull('case_study_id')
            ->get(['client_id', 'case_study_id'])
            ->groupBy('client_id');

        $rows = $clients->map(function (Client $client) use ($projects, $linked) {
            if ($own = $client->getFirstMedia('logo')) {
                return ['id' => $client->id, 'url' => $own->getFullUrl(), 'own' => true, 'case_study' => null];
            }

            // Their case studies: the ones their work points to, then any
            // written under the same name.
            $ids = $linked->get($client->id)?->pluck('case_study_id')->all() ?? [];
            $name = Str::slug($client->name);
            $theirs = $projects->whereIn('id', $ids)
                ->concat($projects->filter(fn (Project $p) => $name !== '' && Str::slug($p->client_name) === $name));
            $study = $theirs->first(fn (Project $p) => $p->getFirstMedia('logo') !== null) ?? $theirs->first();

            return $study ? [
                'id' => $client->id,
                'url' => $study->getFirstMedia('logo')?->getFullUrl(),
                'own' => false,
                'case_study' => $study->slug,
            ] : null;
        });

        return response()->json(['data' => $rows->filter()->values()]);
    }

    public function store(Request $request, Client $client): JsonResponse
    {
        $request->validate([
            // By content, not by name. No SVG: it can carry script, and it
            // would be served from our own CDN domain. The dashboard draws
            // what was chosen down to a small picture first (SVG included):
            // this server has no image library to do it with.
            'file' => ['required', 'file', 'image', 'mimes:jpg,jpeg,png,webp', 'max:1024', 'dimensions:max_width=1024,max_height=1024'],
        ], [
            'file.image' => 'Use a PNG, JPG or WebP image.',
            'file.mimes' => 'Use a PNG, JPG or WebP image.',
            'file.max' => 'This image is over 1 MB. Use a smaller one.',
            'file.dimensions' => 'This image is over 1024 pixels wide or tall. Use a smaller one.',
        ]);

        // A new name each time, so no browser keeps showing the old one.
        $file = $request->file('file');
        $client->addMedia($file)
            ->usingName('logo')
            ->usingFileName('logo-'.Str::lower(Str::random(20)).'.'.$file->extension())
            ->toMediaCollection('logo');

        return $this->index($request);
    }

    public function destroy(Request $request, Client $client): JsonResponse
    {
        $client->clearMediaCollection('logo');

        return $this->index($request);
    }
}
