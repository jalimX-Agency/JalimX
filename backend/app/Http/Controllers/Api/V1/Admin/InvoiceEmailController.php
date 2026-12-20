<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\DocumentResource;
use App\Mail\InvoiceMail;
use App\Models\Document;
use App\Models\Payment;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * The email side of what WhatsApp already does: an issued invoice, or the
 * confirmation of a payment, with the same PDF the dashboard opens.
 */
class InvoiceEmailController extends Controller
{
    public function invoice(Request $request, Document $document): JsonResponse
    {
        $this->refuseUnlessIssued($document);

        return $this->deliver($request, $document, null);
    }

    public function payment(Request $request, Payment $payment): JsonResponse
    {
        $document = $payment->document()->firstOrFail();
        $this->refuseUnlessIssued($document);

        return $this->deliver($request, $document, $payment);
    }

    private function deliver(Request $request, Document $document, ?Payment $payment): JsonResponse
    {
        $data = $request->validate([
            // Defaults to the client's own address; can be whoever pays.
            'to' => ['nullable', 'email:rfc', 'max:190'],
        ]);

        $document->load('client', 'items', 'payments');
        $to = $data['to'] ?? $document->client?->email;

        if (! $to) {
            throw ValidationException::withMessages([
                'to' => 'This client has no email address. Add one on the Details tab, or type it here.',
            ]);
        }

        // A refused send is reported with the provider's own reason, not thrown.
        try {
            Mail::to($to)->send(new InvoiceMail($document, $payment));
        } catch (Throwable $e) {
            report($e);

            return response()->json([
                'message' => 'The email service refused it: '.Str::limit($e->getMessage(), 240).' Nothing was sent.',
            ], 502);
        }

        if ($payment) {
            $payment->forceFill(['emailed_at' => now()])->save();
        } else {
            $document->forceFill(['emailed_at' => now(), 'emailed_to' => $to])->save();
        }

        return response()->json([
            'data' => [
                'sent_to' => $to,
                'document' => new DocumentResource($document->fresh()->load('items', 'payments', 'latestWhatsApp')),
            ],
        ]);
    }

    private function refuseUnlessIssued(Document $document): void
    {
        if ($document->type !== 'invoice' || $document->status !== 'sent' || ! $document->number) {
            throw ValidationException::withMessages([
                'document' => 'Only an issued invoice can be sent. Issue it first.',
            ]);
        }
    }
}
