<?php

namespace App\Http\Controllers;

use App\Models\CashRegister;
use App\Models\CashRegisterSession;
use App\Models\Category;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Sale;
use App\Services\SaleService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class PosController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();

        $openSession = CashRegisterSession::query()
            ->where('status', 'open')
            ->with('register:id,name')
            ->latest('opened_at')
            ->first();

        $myOpenSession = CashRegisterSession::query()
            ->where('status', 'open')
            ->where('user_id', $user->id)
            ->with('register:id,name')
            ->latest('opened_at')
            ->first();

        return Inertia::render('pos/index', [
            'categories' => Category::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']),
            'customers' => Customer::query()->where('is_active', true)->orderBy('name')->get(['id', 'name', 'balance', 'credit_limit']),
            'registers' => CashRegister::query()->where('is_active', true)->get(['id', 'name']),
            'openSession' => $openSession,
            'myOpenSession' => $myOpenSession,
            'allowNegativeStock' => (string) \App\Models\Setting::get('allow_negative_stock', '0') === '1',
            'canToggleNegativeStock' => $user->can('settings.manage'),
            'canDiscount' => $user->can('sales.discount'),
            'currency' => \App\Models\Setting::get('currency', 'DZD'),
        ]);
    }

    public function products(Request $request): JsonResponse
    {
        $query = Product::query()->active()->with(['unit:id,symbol', 'category:id,name']);

        if ($search = trim((string) $request->query('q', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('barcode', $search)
                    ->orWhere('barcode', 'like', "%{$search}%")
                    ->orWhere('name', 'like', "%{$search}%")
                    ->orWhere('sku', 'like', "%{$search}%");
            });
        }

        if ($categoryId = $request->query('category_id')) {
            $query->where('category_id', $categoryId);
        }

        $products = $query->orderBy('name')->limit(40)->get()->map(fn (Product $p) => [
            'id' => $p->id,
            'name' => $p->name,
            'barcode' => $p->barcode,
            'selling_price' => (float) $p->selling_price,
            'wholesale_price' => (float) $p->wholesale_price,
            'stock_quantity' => (float) $p->stock_quantity,
            'unit' => $p->unit?->symbol,
            'category' => $p->category?->name,
            'is_active' => $p->is_active,
        ]);

        return response()->json(['products' => $products]);
    }

    public function checkout(Request $request, SaleService $service): JsonResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', 'exists:products,id'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0'],
            'items.*.unit_price' => ['nullable', 'numeric', 'min:0'],
            'items.*.discount' => ['nullable', 'numeric', 'min:0'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'payments' => ['array'],
            'payments.*.method' => ['required_with:payments', 'in:cash,card,credit'],
            'payments.*.amount' => ['required_with:payments', 'numeric', 'min:0'],
            'payments.*.reference' => ['nullable', 'string', 'max:120'],
            'customer_id' => ['nullable', 'exists:customers,id'],
            'cash_register_session_id' => ['nullable', 'exists:cash_register_sessions,id'],
            'notes' => ['nullable', 'string'],
        ]);

        $sale = $service->create($data, $request->user()->id);

        return response()->json([
            'sale' => $sale->load(['items', 'payments', 'user:id,name', 'customer:id,name']),
            'receipt_url' => route('sales.receipt', $sale),
        ], 201);
    }

    public function toggleNegativeStock(Request $request): JsonResponse
    {
        $allow = $request->boolean('allow');
        \App\Models\Setting::set('allow_negative_stock', $allow ? '1' : '0');
        \App\Services\ActivityLogger::log(
            'settings.negative_stock',
            null,
            $allow ? 'Vente stock 0 autorisée' : 'Vente stock 0 bloquée',
        );

        return response()->json(['allow_negative_stock' => $allow]);
    }

    public function lookup(Request $request): JsonResponse
    {
        $barcode = trim((string) $request->query('barcode', ''));
        if ($barcode === '') {
            return response()->json(['product' => null], 422);
        }
        $product = Product::query()->active()
            ->where(fn ($q) => $q->where('barcode', $barcode)->orWhere('sku', $barcode))
            ->first();

        return response()->json(['product' => $product]);
    }
}
