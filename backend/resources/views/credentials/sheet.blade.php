@php
    /**
     * The access sheet handed to a client. Same paper as the invoice:
     * plain CSS for dompdf (tables, no flex), the print copy of the mark, French.
     *
     * Each login is a block rather than a table row: passwords and URLs
     * are long and unbreakable, and a table squeezes them into columns
     * where a character wraps onto the next line and gets typed wrong.
     * The password sits alone in a boxed monospace field so it can be read
     * out or typed without guessing where it ends.
     */
    $markFile = resource_path('brand/jx-mark-print.svg');
    $mark = is_file($markFile)
        ? 'data:image/svg+xml;base64,'.base64_encode(file_get_contents($markFile))
        : null;
    $total = $credentials->count();
@endphp
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="utf-8">
    <title>Accès — {{ $client->name }}</title>
    <style>
        @page { margin: 20mm 16mm 22mm 16mm; }
        body { font-family: DejaVu Sans, sans-serif; font-size: 10pt; color: #1a1a1a; line-height: 1.45; }
        table { width: 100%; border-collapse: collapse; }
        td { vertical-align: top; }
        .muted { color: #6b6b6b; }
        .small { font-size: 8.5pt; }
        .right { text-align: right; }
        .band { position: fixed; left: -16mm; right: -16mm; top: -20mm; height: 2.2mm; background: #1e64a8; }
        .mark { width: 18mm; }
        .eyebrow { font-size: 7.5pt; letter-spacing: 2px; color: #6b6b6b; }
        .client { font-size: 14pt; font-weight: bold; margin-top: 1mm; }
        .title { font-size: 22pt; letter-spacing: 2px; font-weight: bold; margin-top: 1.5mm; }
        .note {
            margin-top: 5mm;
            padding: 2.5mm 4mm;
            background: #fdf0e4;
            border-left: 1.2mm solid #e8823a;
            font-size: 8.5pt;
            color: #6a3a14;
        }
        .steps { margin-top: 4mm; font-size: 8.5pt; color: #444444; }
        .steps td { width: 33%; padding-right: 5mm; }
        .n { font-weight: bold; color: #1e64a8; }
        .login { margin-top: 4mm; border: 0.5pt solid #cfd3d8; page-break-inside: avoid; }
        .login-head td { padding: 2.5mm 4mm; background: #f2f4f6; border-bottom: 0.5pt solid #cfd3d8; }
        .no { width: 11mm; font-weight: bold; color: #1e64a8; font-size: 12pt; }
        .fields td { padding: 1.3mm 4mm; border-bottom: 0.4pt solid #eceef0; }
        .fields .label { width: 30mm; font-size: 7.5pt; letter-spacing: 1px; color: #6b6b6b; padding-top: 2.4mm; }
        .value { font-family: DejaVu Sans Mono, monospace; word-wrap: break-word; }
        .pw {
            font-family: DejaVu Sans Mono, monospace;
            font-size: 12pt;
            letter-spacing: 1.5px;
            padding: 1.4mm 3mm;
            border: 0.6pt solid #1a1a1a;
            background: #fafafa;
            word-wrap: break-word;
        }
        .footer { position: fixed; left: 0; right: 0; bottom: -16mm; border-top: 0.5pt solid #cfd3d8; padding-top: 2.5mm; }
    </style>
</head>
<body>

<div class="band"></div>

<div class="footer small muted">
    <table><tr>
        <td>
            Un souci pour vous connecter ?
            {{ $from['name'] ?? 'JalimX' }}@if (filled($from['email'] ?? null)) · {{ $from['email'] }}@endif
        </td>
    </tr></table>
</div>

<table>
    <tr>
        <td>
            @if ($mark)
                <img class="mark" src="{{ $mark }}" alt="{{ $from['name'] ?? 'JalimX' }}">
            @endif
        </td>
        <td class="right">
            <div class="eyebrow">DOCUMENT CONFIDENTIEL</div>
            <div class="small muted" style="margin-top: 1mm;">
                {{ now()->format('d/m/Y') }} · {{ $total }} accès
            </div>
        </td>
    </tr>
</table>

<div class="eyebrow" style="margin-top: 6mm;">PRÉPARÉ POUR</div>
<div class="client">{{ $client->legal_name ?: $client->name }}</div>
<div class="title">{{ $total > 1 ? 'VOS ACCÈS' : 'VOTRE ACCÈS' }}</div>

<div class="note">
    <strong>Gardez ce document pour vous.</strong>
    Il contient des mots de passe : ne le transférez pas. Changez chacun à la
    première connexion, puis supprimez ce fichier.
</div>

<table class="steps">
    <tr>
        <td><span class="n">1</span>&nbsp; Ouvrez l’adresse</td>
        <td><span class="n">2</span>&nbsp; Saisissez identifiant et mot de passe</td>
        <td><span class="n">3</span>&nbsp; Changez le mot de passe</td>
    </tr>
</table>

@foreach ($credentials as $credential)
    <div class="login">
        <table class="login-head">
            <tr>
                <td class="no">{{ str_pad((string) $loop->iteration, 2, '0', STR_PAD_LEFT) }}</td>
                <td>
                    <strong>{{ $credential->label }}</strong>
                    @if ($credential->engagement)
                        <div class="small muted">{{ $credential->engagement->title }}</div>
                    @endif
                </td>
            </tr>
        </table>
        <table class="fields">
            @if (filled($credential->url))
                <tr>
                    <td class="label">ADRESSE</td>
                    <td class="value">{{ $credential->url }}</td>
                </tr>
            @endif
            @if (filled($credential->username))
                <tr>
                    <td class="label">IDENTIFIANT</td>
                    <td class="value">{{ $credential->username }}</td>
                </tr>
            @endif
            <tr>
                <td class="label">MOT DE PASSE</td>
                <td>
                    @if (filled($credential->secret))
                        <span class="pw">{{ $credential->secret }}</span>
                    @else
                        <span class="muted">—</span>
                    @endif
                </td>
            </tr>
            @if (filled($credential->notes))
                <tr>
                    <td class="label">NOTES</td>
                    <td class="small">{!! nl2br(e($credential->notes)) !!}</td>
                </tr>
            @endif
        </table>
    </div>
@endforeach

</body>
</html>
