<?php

namespace App\Http\Controllers;

use App\Services\ActivityLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;

class RoleController extends Controller
{
    public function index(): Response
    {
        $permissions = Permission::query()->orderBy('name')->get(['id', 'name'])
            ->groupBy(fn ($p) => explode('.', $p->name)[0]);

        return Inertia::render('roles/index', [
            'roles' => Role::query()->with('permissions:id,name')->withCount('users')->orderBy('name')->get(),
            'permissionGroups' => $permissions,
        ]);
    }

    public function update(Request $request, Role $role): RedirectResponse
    {
        $data = $request->validate([
            'permissions' => ['array'],
            'permissions.*' => ['string', 'exists:permissions,name'],
        ]);

        $role->syncPermissions($data['permissions'] ?? []);
        ActivityLogger::log('role.updated', $role, 'Permissions du rôle '.$role->name.' modifiées', ['permissions' => $data['permissions'] ?? []]);

        return back()->with('success', 'Permissions du rôle mises à jour.');
    }
}
