<?php

namespace App\Http\Controllers;

use App\Http\Requests\SupplierRequest;
use App\Models\Supplier;
use App\Services\ActivityLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class SupplierController extends Controller
{
    public function index(Request $request): Response
    {
        $query = Supplier::query()->withCount('purchases');
        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->orWhere('contact_person', 'like', "%{$search}%");
            });
        }

        return Inertia::render('suppliers/index', [
            'suppliers' => $query->orderBy('name')->paginate(20)->withQueryString(),
            'filters' => $request->only(['search']),
            'stats' => [
                'total' => Supplier::count(),
                'balance' => (float) Supplier::sum('balance'),
            ],
        ]);
    }

    public function show(Supplier $supplier): Response
    {
        return Inertia::render('suppliers/show', [
            'supplier' => $supplier,
            'purchases' => $supplier->purchases()->latest()->paginate(15),
        ]);
    }

    public function store(SupplierRequest $request): RedirectResponse
    {
        $supplier = Supplier::create($request->validated());
        ActivityLogger::log('supplier.created', $supplier, 'Fournisseur créé: '.$supplier->name);

        return back()->with('success', 'Fournisseur créé.');
    }

    public function update(SupplierRequest $request, Supplier $supplier): RedirectResponse
    {
        $supplier->update($request->validated());
        ActivityLogger::log('supplier.updated', $supplier, 'Fournisseur modifié: '.$supplier->name);

        return back()->with('success', 'Fournisseur mis à jour.');
    }

    public function destroy(Supplier $supplier): RedirectResponse
    {
        if ($supplier->purchases()->exists()) {
            $supplier->update(['is_active' => false]);

            return back()->with('success', 'Fournisseur désactivé (achats existants).');
        }
        $supplier->delete();

        return back()->with('success', 'Fournisseur supprimé.');
    }
}
