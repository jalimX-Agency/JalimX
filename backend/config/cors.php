<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS)
    |--------------------------------------------------------------------------
    |
    | The frontend talks to this API with cookies (Sanctum), so credentials must
    | be allowed and each origin listed explicitly - browsers reject a wildcard
    | origin whenever credentials are in play.
    |
    */

    // invite/accept: a team invite sets the password and signs in, like login.
    // whatsapp/media + whatsapp/avatar: the voice player decodes the audio in
    // the browser, and that fetch crosses from the dashboard's origin to this
    // one, so without these paths the browser blocks it and the player falls
    // back to a guessed wave and a 0:00 duration.
    'paths' => ['api/*', 'sanctum/csrf-cookie', 'login', 'logout', 'invite/accept', 'whatsapp/media/*', 'whatsapp/avatar/*'],

    'allowed_methods' => ['*'],

    'allowed_origins' => array_filter(
        array_map('trim', explode(',', (string) env('CORS_ALLOWED_ORIGINS', 'http://localhost:3200')))
    ),

    'allowed_origins_patterns' => [],

    'allowed_headers' => ['*'],

    'exposed_headers' => [],

    'max_age' => 0,

    'supports_credentials' => true,

];
