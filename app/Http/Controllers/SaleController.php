<?php

namespace App\Http\Controllers;

use App\Models\Sale;
use App\Models\Setting;
use App\Services\SaleService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Response as HttpResponse;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class SaleController extends Controller
{
    public function index(Request $request): Response
    {
        $query = Sale::query()->with(['user:id,name', 'customer:id,name'])->withCount('items');

        if ($request->filled('from')) {
            $query->whereDate('sold_at', '>=', $request->date('from'));
        }
        if ($request->filled('to')) {
            $query->whereDate('sold_at', '<=', $request->date('to'));
        }
        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }
        if ($request->filled('user_id')) {
            $query->where('user_id', $request->integer('user_id'));
        }
        if ($search = trim((string) $request->query('search', ''))) {
            $query->where('reference', 'like', "%{$search}%");
        }
        if (! $request->user()->can('sales.view_all')) {
            $query->where('user_id', $request->user()->id);
        }

        return Inertia::render('sales/index', [
            'sales' => $query->latest('sold_at')->paginate(15)->withQueryString(),
            'filters' => $request->only(['from', 'to', 'status', 'user_id', 'search']),
            'canViewAll' => $request->user()->can('sales.view_all'),
        ]);
    }

    public function show(Sale $sale): Response
    {
        $this->authorizeSaleView($sale);

        return Inertia::render('sales/show', [
            'sale' => $sale->load(['items.product:id,name,unit_id', 'items.product.unit:id,symbol', 'payments', 'user:id,name', 'customer:id,name', 'returns.items.product:id,name']),
            'canCancel' => request()->user()->can('sales.cancel'),
            'canRefund' => request()->user()->can('sales.refund'),
        ]);
    }

    public function receipt(Sale $sale): Response
    {
        $this->authorizeSaleView($sale);

        return Inertia::render('sales/receipt', [
            'sale' => $sale->load(['items', 'user:id,name', 'customer:id,name']),
            'shop' => [
                'name' => Setting::get('shop_name', config('app.name')),
                'address' => Setting::get('shop_address', ''),
                'phone' => Setting::get('shop_phone', ''),
                'footer' => Setting::get('receipt_footer', 'Merci de votre visite'),
                'width' => Setting::get('receipt_width', '80'),
                'currency' => Setting::get('currency', 'DZD'),
            ],
        ]);
    }

    public function cancel(Request $request, Sale $sale, SaleService $service)
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:500']]);
        $service->cancel($sale, $data['reason']);

        return back()->with('success', 'Vente annulée et stock restauré.');
    }

    public function export(Request $request)
    {
        $query = Sale::query()->with(['user:id,name', 'customer:id,name']);

        if ($request->filled('from')) {
            $query->whereDate('sold_at', '>=', $request->date('from'));
        }
        if ($request->filled('to')) {
            $query->whereDate('sold_at', '<=', $request->date('to'));
        }
        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }
        if (! $request->user()->can('sales.view_all')) {
            $query->where('user_id', $request->user()->id);
        }

        $rows = $query->latest('sold_at')->get();

        return HttpResponse::streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Reference', 'Date', 'Caissier', 'Client', 'Articles', 'Sous-total', 'Remise', 'Total', 'Statut', 'Paiement'], ';');
            foreach ($rows as $sale) {
                fputcsv($out, [
                    $sale->reference,
                    $sale->sold_at?->format('d/m/Y H:i'),
                    $sale->user?->name,
                    $sale->customer?->name ?? 'Anonyme',
                    $sale->total,
                    $sale->subtotal,
                    $sale->discount,
                    $sale->total,
                    $sale->status,
                    $sale->payment_method,
                ], ';');
            }
            fclose($out);
        }, 'ventes-'.now()->format('Ymd').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function authorizeSaleView(Sale $sale): void
    {
        $user = request()->user();
        if (! $user->can('sales.view_all') && $sale->user_id !== $user->id) {
            abort(403);
        }
    }
}
