<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\StockAdjustment;
use App\Models\StockMovement;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Response as HttpResponse;
use Inertia\Inertia;
use Inertia\Response;

class StockController extends Controller
{
    public function index(Request $request): Response
    {
        $query = StockMovement::query()->with(['product:id,name,barcode,unit_id', 'product.unit:id,symbol', 'user:id,name']);

        if ($request->filled('product_id')) {
            $query->where('product_id', $request->integer('product_id'));
        }
        if ($request->filled('type')) {
            $query->where('type', $request->string('type'));
        }
        if ($request->filled('from')) {
            $query->whereDate('created_at', '>=', $request->date('from'));
        }
        if ($request->filled('to')) {
            $query->whereDate('created_at', '<=', $request->date('to'));
        }

        return Inertia::render('stock/index', [
            'movements' => $query->latest()->paginate(20)->withQueryString(),
            'adjustments' => StockAdjustment::query()->with(['product:id,name', 'user:id,name'])->latest()->limit(15)->get(),
            'filters' => $request->only(['product_id', 'type', 'from', 'to']),
            'types' => ['initial', 'purchase_receive', 'sale', 'customer_return', 'supplier_return', 'adjustment', 'damage', 'expiry', 'inventory'],
            'stats' => [
                'stock_value' => (float) Product::query()->selectRaw('COALESCE(SUM(stock_quantity * purchase_price),0) as v')->value('v'),
                'sell_value' => (float) Product::query()->selectRaw('COALESCE(SUM(stock_quantity * selling_price),0) as v')->value('v'),
                'movements_today' => StockMovement::query()->whereDate('created_at', today())->count(),
            ],
        ]);
    }

    public function export(Request $request)
    {
        $query = StockMovement::query()->with(['product:id,name,barcode', 'user:id,name']);
        if ($request->filled('from')) {
            $query->whereDate('created_at', '>=', $request->date('from'));
        }
        if ($request->filled('to')) {
            $query->whereDate('created_at', '<=', $request->date('to'));
        }
        if ($request->filled('type')) {
            $query->where('type', $request->string('type'));
        }

        $rows = $query->latest()->get();

        return HttpResponse::streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Date', 'Produit', 'Code-barres', 'Type', 'Quantité', 'Avant', 'Après', 'Motif', 'Utilisateur'], ';');
            foreach ($rows as $m) {
                fputcsv($out, [
                    $m->created_at?->format('d/m/Y H:i'),
                    $m->product?->name,
                    $m->product?->barcode,
                    $m->type,
                    $m->quantity,
                    $m->previous_quantity,
                    $m->new_quantity,
                    $m->reason,
                    $m->user?->name,
                ], ';');
            }
            fclose($out);
        }, 'mouvements-stock-'.now()->format('Ymd').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
