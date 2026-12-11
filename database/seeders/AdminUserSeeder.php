<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class AdminUserSeeder extends Seeder
{
    public function run(): void
    {
        $admin = User::firstOrCreate(
            ['email' => 'admin@alimentation.dz'],
            [
                'name' => 'Administrateur',
                'password' => Hash::make('password'),
                'is_active' => true,
                'locale' => 'fr',
                'email_verified_at' => now(),
            ],
        );
        $admin->syncRoles(['admin']);

        $manager = User::firstOrCreate(
            ['email' => 'manager@alimentation.dz'],
            ['name' => 'Gérant', 'password' => Hash::make('password'), 'is_active' => true, 'locale' => 'fr', 'email_verified_at' => now()],
        );
        $manager->syncRoles(['manager']);

        $cashier = User::firstOrCreate(
            ['email' => 'caissier@alimentation.dz'],
            ['name' => 'Caissier', 'password' => Hash::make('password'), 'is_active' => true, 'locale' => 'fr', 'email_verified_at' => now()],
        );
        $cashier->syncRoles(['cashier']);

        $stock = User::firstOrCreate(
            ['email' => 'stock@alimentation.dz'],
            ['name' => 'Gestionnaire de stock', 'password' => Hash::make('password'), 'is_active' => true, 'locale' => 'fr', 'email_verified_at' => now()],
        );
        $stock->syncRoles(['stock_manager']);
    }
}
