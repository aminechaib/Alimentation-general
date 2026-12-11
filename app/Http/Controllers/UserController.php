<?php

namespace App\Http\Controllers;

use App\Http\Requests\UserRequest;
use App\Models\User;
use App\Services\ActivityLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Inertia\Inertia;
use Inertia\Response;
use Spatie\Permission\Models\Role;

class UserController extends Controller
{
    public function index(Request $request): Response
    {
        $query = User::query()->with('roles');
        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(fn ($q) => $q->where('name', 'like', "%{$search}%")->orWhere('email', 'like', "%{$search}%"));
        }

        return Inertia::render('users/index', [
            'users' => $query->orderBy('name')->paginate(20)->withQueryString(),
            'roles' => Role::query()->orderBy('name')->get(['id', 'name']),
            'filters' => $request->only(['search']),
        ]);
    }

    public function store(UserRequest $request): RedirectResponse
    {
        $data = $request->validated();
        $roles = $data['roles'];
        unset($data['roles']);
        $data['password'] = Hash::make($data['password']);
        $data['is_active'] = $data['is_active'] ?? true;

        $user = User::create($data);
        $user->syncRoles($roles);
        ActivityLogger::log('user.created', $user, 'Utilisateur créé: '.$user->name, ['roles' => $roles]);

        return back()->with('success', 'Utilisateur créé.');
    }

    public function update(UserRequest $request, User $user): RedirectResponse
    {
        $data = $request->validated();
        $roles = $data['roles'];
        unset($data['roles']);
        if (empty($data['password'])) {
            unset($data['password']);
        } else {
            $data['password'] = Hash::make($data['password']);
        }
        $user->update($data);
        $user->syncRoles($roles);
        ActivityLogger::log('user.updated', $user, 'Utilisateur modifié: '.$user->name, ['roles' => $roles]);

        return back()->with('success', 'Utilisateur mis à jour.');
    }

    public function toggle(User $user): RedirectResponse
    {
        if ($user->id === auth()->id()) {
            return back()->with('error', 'Vous ne pouvez pas désactiver votre propre compte.');
        }
        $user->update(['is_active' => ! $user->is_active]);
        ActivityLogger::log('user.toggled', $user, ($user->is_active ? 'Activé' : 'Désactivé').': '.$user->name);

        return back()->with('success', 'Statut mis à jour.');
    }

    public function destroy(User $user): RedirectResponse
    {
        if ($user->id === auth()->id()) {
            return back()->with('error', 'Vous ne pouvez pas supprimer votre propre compte.');
        }
        if ($user->sales()->exists()) {
            $user->update(['is_active' => false]);

            return back()->with('success', 'Utilisateur désactivé (ventes existantes).');
        }
        $user->delete();

        return back()->with('success', 'Utilisateur supprimé.');
    }
}
