<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\DocumentResource;
use App\Models\Document;
use App\Services\InvoiceReminders;
use App\Support\InvoicingSettings;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * The invoicing automation: its settings, a reminder sent by hand, and
 * whether the host is running the scheduler at all.
 */
class InvoicingController extends Controller
{
    public function settings(): JsonResponse
    {
        return response()->json(['data' => InvoicingSettings::current()]);
    }

    public function updateSettings(Request $request): JsonResponse
    {
        $data = $request->validate([
            'auto_drafts' => ['required', 'boolean'],
            'draft_lookback_months' => ['required', 'integer', 'min:1', 'max:12'],
            'unbilled_lookback_months' => ['required', 'integer', 'min:1', 'max:60'],
            'reminders_enabled' => ['required', 'boolean'],
            'reminder_first_after_days' => ['required', 'integer', 'min:0', 'max:60'],
            'reminder_every_days' => ['required', 'integer', 'min:1', 'max:60'],
            'reminder_max' => ['required', 'integer', 'min:1', 'max:10'],
        ]);

        InvoicingSettings::save($data);

        return response()->json(['data' => InvoicingSettings::current()]);
    }

    /**
     * One reminder now, whatever the schedule says: a person pressed the
     * button, so the "enabled" switch (which gates the automatic ones) does
     * not apply.
     */
    public function remind(Document $document, InvoiceReminders $reminders): JsonResponse
    {
        $document->loadMissing('items', 'payments');

        if ($document->client_id === null) {
            throw ValidationException::withMessages([
                'document' => 'A quick invoice has no client to remind.',
            ]);
        }

        if ($document->type !== 'invoice' || $document->status !== 'sent' || $document->balanceCentimes() <= 0) {
            throw ValidationException::withMessages([
                'document' => 'Only an issued invoice that still has something to pay can be chased.',
            ]);
        }

        try {
            $reminders->remind($document);
        } catch (ValidationException $e) {
            throw $e;
        } catch (Throwable $e) {
            report($e);

            return response()->json(['message' => 'Nothing was sent. '.mb_substr($e->getMessage(), 0, 250)], 502);
        }

        return response()->json(['data' => new DocumentResource($document->fresh()->load('items', 'payments'))]);
    }

    /**
     * Is `schedule:run` being run every minute? The scheduler writes a
     * heartbeat each minute; stale or missing means reminders and drafts are
     * not going out, whatever the settings say.
     */
    public function scheduler(): JsonResponse
    {
        $beat = Cache::get('scheduler.heartbeat');
        $at = $beat ? Carbon::parse($beat) : null;

        return response()->json(['data' => [
            'running' => $at !== null && $at->gt(now()->subMinutes(3)),
            'last_heartbeat' => $at?->toIso8601String(),
        ]]);
    }
}
