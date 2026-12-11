<?php

namespace App\Http\Controllers;

use App\Models\Unit;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class UnitController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('settings/units', [
            'units' => Unit::query()->withCount('products')->orderBy('name')->get(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:60', 'unique:units,name'],
            'symbol' => ['required', 'string', 'max:16'],
            'allows_fraction' => ['boolean'],
        ]);
        Unit::create($data);

        return back()->with('success', 'Unité créée.');
    }

    public function update(Request $request, Unit $unit): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:60', Rule::unique('units', 'name')->ignore($unit->id)],
            'symbol' => ['required', 'string', 'max:16'],
            'allows_fraction' => ['boolean'],
        ]);
        $unit->update($data);

        return back()->with('success', 'Unité mise à jour.');
    }

    public function destroy(Unit $unit): RedirectResponse
    {
        if ($unit->products()->exists()) {
            return back()->with('error', 'Unité utilisée par des produits.');
        }
        $unit->delete();

        return back()->with('success', 'Unité supprimée.');
    }
}
