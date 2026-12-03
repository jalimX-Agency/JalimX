<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** A saved answer, inserted in the composer by typing /shortcut. */
class WhatsAppQuickReply extends Model
{
    protected $table = 'whatsapp_quick_replies';

    protected $fillable = ['shortcut', 'body'];
}
