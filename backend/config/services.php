<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    /*
     * The Next.js frontend. Used to invalidate its cached content tags after an
     * edit - see App\Services\SiteRevalidator.
     */
    'frontend' => [
        'url' => env('FRONTEND_URL'),
        'revalidate_secret' => env('REVALIDATE_SECRET'),
        // Public reads answer only the site's own server (App\Http\Middleware\RequireSiteKey).
        'enforce_site_key' => (bool) env('SITE_API_ENFORCE', false),
    ],

    /*
     * Where "someone filled in the contact form" is emailed. Unset, no email
     * is sent; the lead is still saved and waits in the dashboard.
     */
    'leads' => [
        'notify' => env('LEADS_NOTIFY_EMAIL'),
    ],

    /*
     * Cloudflare Turnstile, the check on the contact form. Unset, the form
     * works as it always did; set, an enquiry needs a token made on our site
     * (App\Services\Turnstile).
     */
    'turnstile' => [
        'secret' => env('TURNSTILE_SECRET_KEY'),
        'hostnames' => array_values(array_filter(array_map(
            'trim',
            explode(',', (string) env('TURNSTILE_HOSTNAMES', 'jalimx.com,www.jalimx.com'))
        ))),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    /*
     * Task reminders, sent to the agency's own phone. Not the client's —
     * this is Mohamed's WhatsApp, not a client-facing channel.
     */
    'whatsapp' => [
        'token' => env('WHATSAPP_TOKEN'),
        'phone_number_id' => env('WHATSAPP_PHONE_NUMBER_ID'),
        'business_account_id' => env('WHATSAPP_BUSINESS_ACCOUNT_ID'),
        // Send ogg/opus as a real voice note. Set to false to send plain audio again.
        'voice_flag' => env('WHATSAPP_VOICE_FLAG', true),
        // International format, no "+" or leading zeros: 2126XXXXXXXX.
        'recipient' => env('WHATSAPP_RECIPIENT'),
        // Signs every webhook Meta posts, so a forged one is refused.
        'app_secret' => env('FACEBOOK_APP_SECRET'),
        // Chosen here and given to Meta; proves the webhook URL is ours.
        'verify_token' => env('WHATSAPP_VERIFY_TOKEN'),
        // Who is emailed when a message arrives; defaults to the leads address.
        'notify' => env('WHATSAPP_NOTIFY_EMAIL', env('LEADS_NOTIFY_EMAIL')),
    ],

];
