<?php

use App\Support\Permissions;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Clients made before the creator was recorded belong to the owner. Only
 * rows still empty are filled, so running it again changes nothing, and
 * nothing is touched when there is no owner yet. Clients only; no invoices,
 * payments or other records.
 */
return new class extends Migration
{
    public function up(): void
    {
        $ownerId = DB::table('users')
            ->join('model_has_roles', function ($join) {
                $join->on('model_has_roles.model_id', '=', 'users.id')
                    ->where('model_has_roles.model_type', '=', \App\Models\User::class);
            })
            ->join('roles', 'roles.id', '=', 'model_has_roles.role_id')
            ->where('roles.name', Permissions::OWNER_ROLE)
            ->orderBy('users.id')
            ->value('users.id');

        if ($ownerId === null) {
            return;
        }

        DB::table('clients')->whereNull('created_by')->update(['created_by' => $ownerId]);
    }

    public function down(): void
    {
        // Left as is: the column itself is removed by the migration that added it.
    }
};
