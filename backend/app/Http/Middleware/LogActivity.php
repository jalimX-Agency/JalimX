<?php

namespace App\Http\Middleware;

use App\Models\Client;
use App\Models\Credential;
use App\Models\Document;
use App\Models\Engagement;
use App\Models\Lead;
use App\Models\Payment;
use App\Models\Task;
use App\Models\User;
use App\Models\WhatsAppContact;
use App\Support\Activity;
use Closure;
use Illuminate\Http\Request;
use Spatie\Permission\Models\Role;
use Symfony\Component\HttpFoundation\Response;

/**
 * Remembers what people do in the dashboard, in one place so a new route
 * cannot forget. Only requests that worked are written down; reads are
 * ignored except the ones that show a secret.
 *
 * Each known route has a plain label, a group for the filter chips and a
 * "sensitive" flag. Any other change is still recorded, with a generic label.
 */
class LogActivity
{
    /** 'METHOD uri after api/v1/admin/' => [action, label, category, sensitive] */
    private const KNOWN = [
        'GET credentials/{credential}/reveal' => ['login.reveal', 'Showed a password', 'logins', true],
        'POST clients/{client}/credentials/sheet' => ['login.sheet', 'Downloaded the logins PDF', 'logins', true],
        'POST clients/{client}/credentials/send' => ['login.send', 'Sent the logins PDF by email', 'logins', true],
        'POST clients/{client}/credentials/whatsapp' => ['login.whatsapp', 'Sent the logins on WhatsApp', 'logins', true],
        'POST clients/{client}/credentials' => ['login.add', 'Added a login', 'logins', false],
        'PUT credentials/{credential}' => ['login.edit', 'Changed a login', 'logins', true],
        'DELETE credentials/{credential}' => ['login.delete', 'Deleted a login', 'logins', true],
        'DELETE clients/{client}' => ['client.delete', 'Deleted a client', 'work', true],
        'POST clients' => ['client.add', 'Added a client', 'work', false],
        'PUT clients/{client}' => ['client.edit', 'Changed a client', 'work', false],
        'POST clients/{client}/logo' => ['client.logo', 'Changed a client\'s logo', 'work', false],
        'DELETE clients/{client}/logo' => ['client.logo', 'Removed a client\'s logo', 'work', false],
        'DELETE engagements/{engagement}' => ['work.delete', 'Deleted a piece of work', 'work', true],
        'DELETE attachments/{attachment}' => ['file.delete', 'Deleted a file', 'work', true],
        'DELETE documents/{document}' => ['document.delete', 'Deleted an invoice or quote', 'money', true],
        'POST documents/{document}/issue' => ['document.issue', 'Issued an invoice or quote', 'money', false],
        'POST documents/{document}/status' => ['document.status', 'Changed the status of an invoice', 'money', false],
        'PUT documents/{document}/amend' => ['document.amend', 'Amended an issued invoice', 'money', true],
        'POST documents/{document}/credit-note' => ['document.credit', 'Wrote a credit note', 'money', true],
        'POST documents/{document}/correct' => ['document.correct', 'Corrected an invoice', 'money', true],
        'POST documents/{document}/reminder' => ['document.reminder', 'Sent a payment reminder', 'money', false],
        'POST documents/{document}/whatsapp' => ['document.whatsapp', 'Sent an invoice on WhatsApp', 'money', false],
        'POST documents/{document}/email' => ['document.email', 'Sent an invoice by email', 'money', false],
        'POST payments/{payment}/email' => ['payment.email', 'Confirmed a payment by email', 'money', false],
        'POST documents/{document}/payments' => ['payment.add', 'Recorded a payment', 'money', false],
        'DELETE payments/{payment}' => ['payment.delete', 'Deleted a payment', 'money', true],
        'POST documents' => ['document.quick', 'Wrote a quick invoice', 'money', false],
        'DELETE expenses/{expense}' => ['expense.delete', 'Deleted an expense', 'money', true],
        'POST expenses' => ['expense.add', 'Added an expense', 'money', false],
        'POST team/invites' => ['team.invite', 'Invited someone', 'team', true],
        'POST team/{user}/invite' => ['team.reinvite', 'Sent a new invite link', 'team', false],
        'PATCH team/{user}' => ['team.change', 'Changed a team member', 'team', true],
        'DELETE team/{user}' => ['team.remove', 'Removed an invite', 'team', true],
        'POST roles' => ['role.add', 'Created a role', 'team', true],
        'PUT roles/{role}' => ['role.edit', 'Changed what a role can do', 'team', true],
        'DELETE roles/{role}' => ['role.delete', 'Deleted a role', 'team', true],
        'POST inbox/{contact}/reply' => ['inbox.reply', 'Replied on WhatsApp', 'work', false],
        'DELETE leads/{lead}' => ['lead.delete', 'Deleted a lead', 'work', true],
        'POST leads/{lead}/reply' => ['lead.reply', 'Answered a lead', 'work', false],
        'DELETE tasks/{task}' => ['task.delete', 'Deleted a task', 'work', false],
    ];

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        $user = $request->user();
        $route = $request->route();
        if (! $user || ! $route || $response->getStatusCode() >= 400) {
            return $response;
        }

        $key = $request->method().' '.preg_replace('#^api/v1/admin/#', '', $route->uri());
        $known = self::KNOWN[$key] ?? null;

        // Reads are not history, except the ones in the list above.
        if (! $known && in_array($request->method(), ['GET', 'HEAD', 'OPTIONS'], true)) {
            return $response;
        }
        // Saving the same thing again and again (ticks, drags, drafts) is noise.
        if (! $known) {
            return $response;
        }

        [$action, $label, $category, $sensitive] = $known;
        $subject = null;
        foreach ($route->parameters() as $value) {
            $subject ??= self::subjectOf($value);
        }
        if ($subject === null && $request->input('name') && str_starts_with($action, 'team.invite')) {
            $subject = (string) $request->input('name');
        }
        if ($action === 'team.remove' && $request->filled('confirm_email')) {
            $action = 'team.delete';
            $label = 'Deleted a team member for good';
        }
        if ($action === 'team.change' && $request->has('role') && $subject) {
            $label = 'Changed the role of a team member to '.$request->input('role');
        }
        if ($action === 'team.change' && $request->has('is_active')) {
            $label = $request->boolean('is_active') ? 'Switched a team member on' : 'Switched a team member off';
        }

        Activity::record($request, $user, $action, $label, $subject, $category, $sensitive);

        return $response;
    }

    /** A name a person would recognise for the record the route names. */
    private static function subjectOf(mixed $value): ?string
    {
        return match (true) {
            $value instanceof Client => (string) $value->name,
            $value instanceof Credential => trim($value->label.($value->client ? ' ('.$value->client->name.')' : '')),
            $value instanceof Document => (string) ($value->number ?: 'Draft #'.$value->id).($value->client ? ' ('.$value->client->name.')' : ''),
            $value instanceof Payment => $value->document ? (string) ($value->document->number ?: 'Draft #'.$value->document->id) : null,
            $value instanceof Engagement => (string) $value->title,
            $value instanceof Task => (string) $value->title,
            $value instanceof User => (string) $value->name,
            $value instanceof Role => (string) $value->name,
            $value instanceof Lead => (string) $value->name,
            $value instanceof WhatsAppContact => (string) $value->name,
            default => null,
        };
    }
}
