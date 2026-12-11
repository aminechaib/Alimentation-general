<?php

namespace App\Http\Controllers;

use App\Http\Requests\CustomerRequest;
use App\Models\Customer;
use App\Models\CustomerPayment;
use App\Services\ActivityLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class CustomerController extends Controller
{
    public function index(Request $request): Response
    {
        $query = Customer::query();
        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(fn ($q) => $q->where('name', 'like', "%{$search}%")->orWhere('phone', 'like', "%{$search}%"));
        }

        return Inertia::render('customers/index', [
            'customers' => $query->orderBy('name')->paginate(20)->withQueryString(),
            'filters' => $request->only(['search']),
            'stats' => [
                'total' => Customer::count(),
                'debt' => (float) Customer::where('balance', '>', 0)->sum('balance'),
                'with_debt' => Customer::where('balance', '>', 0)->count(),
            ],
        ]);
    }

    public function show(Customer $customer): Response
    {
        return Inertia::render('customers/show', [
            'customer' => $customer,
            'sales' => $customer->sales()->withCount('items')->latest('sold_at')->paginate(10, ['*'], 'sales_page'),
            'payments' => $customer->payments()->with('user:id,name')->latest('paid_at')->paginate(10, ['*'], 'payments_page'),
        ]);
    }

    public function store(CustomerRequest $request): RedirectResponse
    {
        $customer = Customer::create($request->validated());
        ActivityLogger::log('customer.created', $customer, 'Client créé: '.$customer->name);

        return back()->with('success', 'Client créé.');
    }

    public function update(CustomerRequest $request, Customer $customer): RedirectResponse
    {
        $customer->update($request->validated());

        return back()->with('success', 'Client mis à jour.');
    }

    public function destroy(Customer $customer): RedirectResponse
    {
        if ($customer->sales()->exists()) {
            $customer->update(['is_active' => false]);

            return back()->with('success', 'Client désactivé.');
        }
        $customer->delete();

        return back()->with('success', 'Client supprimé.');
    }

    public function addPayment(Request $request, Customer $customer): RedirectResponse
    {
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01'],
            'method' => ['required', 'in:cash,card,bank'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        DB::transaction(function () use ($customer, $data) {
            CustomerPayment::create([
                'customer_id' => $customer->id,
                'amount' => $data['amount'],
                'method' => $data['method'],
                'user_id' => auth()->id(),
                'paid_at' => now(),
                'notes' => $data['notes'] ?? null,
            ]);
            $customer->decrement('balance', (float) $data['amount']);
            ActivityLogger::log('customer.payment', $customer, 'Règlement client '.$customer->name, ['amount' => (float) $data['amount']]);
        });

        return back()->with('success', 'Règlement enregistré.');
    }
}
