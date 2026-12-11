<?php

namespace App\Http\Controllers;

use App\Http\Requests\PurchaseRequest;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\Supplier;
use App\Services\PurchaseService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class PurchaseController extends Controller
{
    public function index(Request $request): Response
    {
        $query = Purchase::query()->with(['supplier:id,name', 'user:id,name']);
        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }
        if ($request->filled('supplier_id')) {
            $query->where('supplier_id', $request->integer('supplier_id'));
        }
        if ($request->filled('from')) {
            $query->whereDate('order_date', '>=', $request->date('from'));
        }
        if ($request->filled('to')) {
            $query->whereDate('order_date', '<=', $request->date('to'));
        }
        if ($search = trim((string) $request->query('search', ''))) {
            $query->where('reference', 'like', "%{$search}%");
        }

        return Inertia::render('purchases/index', [
            'purchases' => $query->latest()->paginate(15)->withQueryString(),
            'suppliers' => Supplier::query()->orderBy('name')->get(['id', 'name']),
            'filters' => $request->only(['status', 'supplier_id', 'from', 'to', 'search']),
        ]);
    }

    public function create(): Response
    {
        return Inertia::render('purchases/create', [
            'suppliers' => Supplier::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function show(Purchase $purchase): Response
    {
        return Inertia::render('purchases/show', [
            'purchase' => $purchase->load(['items.product:id,name,barcode', 'supplier', 'user:id,name', 'payments']),
            'canReceive' => in_array($purchase->status, ['draft', 'ordered', 'partially_received'], true),
        ]);
    }

    public function store(PurchaseRequest $request, PurchaseService $service): RedirectResponse
    {
        $purchase = $service->create($request->validated(), $request->user()->id);

        return redirect()->route('purchases.show', $purchase)->with('success', 'Achat enregistré.');
    }

    public function receive(Request $request, Purchase $purchase, PurchaseService $service): RedirectResponse
    {
        $service->receive($purchase, null, $request->user()->id);

        return back()->with('success', 'Marchandises réceptionnées, stock mis à jour.');
    }

    public function pay(Request $request, Purchase $purchase, PurchaseService $service): RedirectResponse
    {
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01'],
            'method' => ['required', 'in:cash,card,bank'],
        ]);
        $service->pay($purchase, (float) $data['amount'], $data['method'], $request->user()->id);

        return back()->with('success', 'Paiement enregistré.');
    }

    public function cancel(Purchase $purchase): RedirectResponse
    {
        if (in_array($purchase->status, ['received', 'partially_received'], true)) {
            return back()->with('error', 'Un achat réceptionné ne peut pas être annulé.');
        }
        $purchase->update(['status' => 'cancelled']);

        return back()->with('success', 'Achat annulé.');
    }

    public function searchProducts(Request $request): JsonResponse
    {
        $search = trim((string) $request->query('q', ''));
        $products = Product::query()->active()
            ->when($search !== '', fn ($q) => $q->where(fn ($w) => $w->where('name', 'like', "%{$search}%")->orWhere('barcode', 'like', "%{$search}%")))
            ->orderBy('name')->limit(25)
            ->get(['id', 'name', 'barcode', 'purchase_price', 'selling_price', 'stock_quantity']);

        return response()->json(['products' => $products]);
    }
}
