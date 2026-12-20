<x-mail::message>
Bonjour{{ $name ? ' '.$name : '' }},

@if ($received)
Nous confirmons la bonne réception de votre paiement de **{{ $received }}**{{ $paidOn ? " du {$paidOn}" : '' }}, pour la facture {{ $number }}.

@if ($due)
Reste à payer : **{{ $due }}**.
@else
Votre facture est désormais entièrement réglée. Merci !
@endif
@else
Vous trouverez en pièce jointe la facture **{{ $number }}**{{ $subjectLine ? " ({$subjectLine})" : '' }}.

@if ($due)
Montant à régler : **{{ $due }}**{{ $dueDate ? ", avant le {$dueDate}" : '' }}.
@else
Cette facture est entièrement réglée.
@endif
@endif

@if ($received)
La facture à jour est jointe à ce message.

@endif
Pour toute question, répondez simplement à ce message.

Bien cordialement,<br>
{{ config('app.name') }}
</x-mail::message>
