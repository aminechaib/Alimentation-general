<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class RolePermissionSeeder extends Seeder
{
    public const PERMISSIONS = [
        'products.view', 'products.create', 'products.update', 'products.delete',
        'categories.manage',
        'suppliers.view', 'suppliers.manage',
        'purchases.view', 'purchases.create', 'purchases.receive', 'purchases.manage',
        'sales.pos', 'sales.view', 'sales.view_all', 'sales.cancel', 'sales.refund', 'sales.discount',
        'stock.view', 'stock.adjust',
        'expenses.view', 'expenses.create', 'expenses.manage',
        'cash.view', 'cash.open', 'cash.close', 'cash.view_all', 'cash.deposit', 'cash.withdraw',
        'customers.view', 'customers.manage',
        'returns.view', 'returns.create',
        'reports.view', 'reports.financial',
        'users.manage', 'roles.manage', 'settings.manage', 'logs.view',
    ];

    public const ROLE_PERMISSIONS = [
        'admin' => '*',
        'manager' => [
            'products.view', 'products.create', 'products.update', 'products.delete', 'categories.manage',
            'suppliers.view', 'suppliers.manage', 'purchases.view', 'purchases.create', 'purchases.receive', 'purchases.manage',
            'sales.pos', 'sales.view', 'sales.view_all', 'sales.cancel', 'sales.refund', 'sales.discount',
            'stock.view', 'stock.adjust', 'expenses.view', 'expenses.create', 'expenses.manage',
            'cash.view', 'cash.open', 'cash.close', 'cash.view_all', 'cash.deposit', 'cash.withdraw',
            'customers.view', 'customers.manage', 'returns.view', 'returns.create',
            'reports.view', 'reports.financial',
        ],
        'cashier' => [
            'sales.pos', 'sales.view', 'sales.discount', 'cash.view', 'cash.open', 'cash.close', 'cash.deposit',
            'customers.view', 'returns.view',
        ],
        'stock_manager' => [
            'products.view', 'products.update', 'stock.view', 'stock.adjust',
            'suppliers.view', 'purchases.view', 'purchases.receive', 'reports.view',
        ],
    ];

    public function run(): void
    {
        foreach (self::PERMISSIONS as $permission) {
            Permission::findOrCreate($permission, 'web');
        }

        foreach (self::ROLE_PERMISSIONS as $roleName => $permissions) {
            $role = Role::findOrCreate($roleName, 'web');
            $permissions = $permissions === '*' ? self::PERMISSIONS : $permissions;
            $role->syncPermissions($permissions);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
}
