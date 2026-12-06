<?php

use App\Http\Controllers\Api\V1\Admin\AttachmentController;
use App\Http\Controllers\Api\V1\Admin\DocumentPdfController;
use App\Http\Controllers\Api\V1\Admin\InboxController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\InviteController;
use App\Http\Controllers\PasswordResetController;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('welcome');
});

/*
 * Dashboard session auth.
 *
 * On the web routes, not under /api: Sanctum's SPA mode authenticates with the
 * ordinary session cookie, and only this middleware group starts a session.
 * The cookie is httpOnly, so a script running on the page cannot read it the
 * way it could read a token kept in localStorage.
 *
 * The throttle here is a blunt ceiling on the route; AuthController applies the
 * real one, keyed per email and address.
 */
Route::post('/login', [AuthController::class, 'login'])
    ->middleware('throttle:20,1')
    ->name('login');

/*
 * The printable quote or invoice.
 *
 * On the web routes rather than under /api, because the dashboard opens it
 * as a link in a new tab. A top-level navigation carries no Origin header,
 * and Sanctum reads that as a token request with no token - so the same
 * cookie that authenticates every other call would be ignored here. The
 * session is checked in the controller rather than by the auth middleware,
 * which would answer a signed-out visitor with a redirect to a login route
 * that only accepts POST.
 */
Route::get('/documents/{document}/pdf', DocumentPdfController::class)
    ->name('documents.pdf');

/*
 * Downloading a file kept against a piece of work. Here for the same
 * reason as the PDF above: it is followed as a link, and a link carries no
 * Origin header for Sanctum to recognise.
 */
Route::get('/attachments/{attachment}/download', [AttachmentController::class, 'download'])
    ->name('attachments.download');

Route::get('/attachments/{attachment}/preview', [AttachmentController::class, 'preview'])
    ->name('attachments.preview');

/*
 * A file from a WhatsApp conversation — a photo, a voice note, a PDF.
 * Here for the same reason as attachments: an <img> or a link carries no
 * Origin header for Sanctum to recognise.
 */
Route::get('/whatsapp/media/{message}', [InboxController::class, 'media'])
    ->name('whatsapp.media');

/* A conversation's picture, uploaded in the dashboard. Same reason as media. */
Route::get('/whatsapp/avatar/{contact}', [InboxController::class, 'avatarImage'])
    ->name('whatsapp.avatar');

/*
 * Accepting a team invite: sets the password and signs the person in, with
 * the same session cookie as login, so it lives beside login.
 */
Route::post('/invite/accept', [InviteController::class, 'accept'])
    ->middleware('throttle:10,1')
    ->name('invite.accept');

/*
 * Forgot password: ask for a link, then choose a new one from it. Public,
 * rate limited, and the first answer never says whether the address exists.
 */
Route::post('/forgot-password', [PasswordResetController::class, 'forgot'])
    ->middleware('throttle:5,1')
    ->name('password.email');
Route::post('/reset-password', [PasswordResetController::class, 'reset'])
    ->middleware('throttle:10,1')
    ->name('password.update');

Route::post('/logout', [AuthController::class, 'logout'])
    ->middleware('auth:sanctum')
    ->name('logout');
