<?php

namespace App\Http\Middleware;

use App\Models\Attachment;
use App\Models\Client;
use App\Models\Credential;
use App\Models\Document;
use App\Models\Engagement;
use App\Models\Payment;
use App\Models\Task;
use App\Models\WhatsAppContact;
use App\Support\ClientScope;
use App\Support\ItemAccess;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Every admin route that names a record tied to a client checks that the
 * person may reach that client. One place, so a new route cannot forget.
 *
 * Answered with 404 rather than 403: someone limited to their own clients
 * does not learn that another client's invoice 37 exists.
 */
class EnforceClientScope
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        // Assignments can change between requests; never trust a previous answer.
        ClientScope::forget();

        if (ClientScope::limited($user)) {
            $route = $request->route();
            $needs = self::needs($route?->gatherMiddleware() ?? [], $route?->uri() ?? '');

            foreach ($route?->parameters() ?? [] as $value) {
                [$clientId, $unlinked] = self::clientOf($value);
                if ($clientId === false) {
                    continue;
                }
                abort_unless(ClientScope::allows($user, $clientId, $unlinked), 404);

                // Reachable is not the same as allowed: the assignment says
                // what this person may do on this client, area by area.
                if ($clientId !== null) {
                    foreach ($needs as [$area, $rank]) {
                        abort_unless(self::reaches($user, $value, $clientId, $area, $rank, $request->isMethod('POST') && str_ends_with($route->uri(), '/engagements')), 403, 'You do not have access to this on this client.');
                    }
                }
            }
        }

        return $next($request);
    }

    /**
     * Whether the person may do this much here. Where an area is picked item
     * by item, the item in the request must be one they were given; the client
     * itself still opens, so the items they have can be reached.
     */
    private static function reaches(mixed $user, mixed $value, int $clientId, string $area, int $rank, bool $creatingWork = false): bool
    {
        // Picked item by item, a member may still make works on a client they made.
        if ($creatingWork && $area === 'work' && $value instanceof Client && (int) $value->created_by === (int) $user->id
            && ClientScope::mode($user, $clientId, 'work') === 'selected') {
            return true;
        }
        // A file also needs its work, when works are picked one by one.
        if ($value instanceof Attachment && ClientScope::mode($user, $clientId, 'work') === 'selected'
            && ItemAccess::rank($user, 'engagement', $clientId, (int) $value->engagement_id) < 1) {
            return false;
        }
        if (ClientScope::mode($user, $clientId, $area) === 'selected') {
            $kind = ItemAccess::KINDS[$area];
            $own = match (true) {
                $value instanceof Engagement => $kind === 'engagement' ? $value->id : null,
                $value instanceof Attachment => $kind === 'attachment' ? $value->id : null,
                $value instanceof Task => $kind === 'task' ? $value->id : null,
                $value instanceof Credential => $kind === 'credential' ? $value->id : null,
                default => null,
            };
            if ($own !== null) {
                // A task or a file also follows the team of its work.
                $work = $value instanceof Task || $value instanceof Attachment ? (int) $value->engagement_id : 0;

                return max(ItemAccess::rank($user, $kind, $clientId, $own), ItemAccess::viaWork($user, $clientId, $area, $work)) >= $rank;
            }
            if ($value instanceof Client && $area === 'work' && $rank === 1) {
                return true;
            }
        }

        return ClientScope::level($user, $clientId, $area) >= $rank;
    }

    /**
     * The areas and levels a route asks for, read from its can: rules.
     *
     * @param  array<int, mixed>  $middleware
     * @return list<array{0: string, 1: int}>
     */
    public static function needs(array $middleware, string $uri): array
    {
        $out = [];
        foreach ($middleware as $m) {
            if (is_string($m) && str_starts_with($m, 'can:')) {
                $need = ClientScope::requirement(substr($m, 4), $uri);
                if ($need) {
                    $out[] = $need;
                }
            }
        }

        return $out;
    }

    /**
     * The client a bound model belongs to: [client id or null, permission
     * that allows "no client"], or [false, null] for anything not tied to one.
     *
     * @return array{0: int|null|false, 1: string|null}
     */
    public static function clientOf(mixed $value): array
    {
        return match (true) {
            $value instanceof Client => [$value->id, null],
            $value instanceof Engagement, $value instanceof Document, $value instanceof Credential => [$value->client_id, null],
            $value instanceof Payment => [$value->document?->client_id, null],
            $value instanceof Attachment => [$value->engagement?->client_id, null],
            $value instanceof Task => [$value->client_id ?? $value->engagement?->client_id, null],
            $value instanceof WhatsAppContact => [$value->client_id, 'inbox.unlinked'],
            default => [false, null],
        };
    }
}
