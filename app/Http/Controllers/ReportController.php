<?php

namespace App\Http\Controllers;

use App\Models\CashRegisterSession;
use App\Models\Category;
use App\Models\Expense;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\Supplier;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Response as HttpResponse;
use Inertia\Inertia;
use Inertia\Response;

class ReportController extends Controller
{
    public function index(Request $request): Response
    {
        [$from, $to] = $this->range($request);
        $canFinancial = $request->user()->can('reports.financial');

        $salesBase = Sale::query()->where('status', 'completed')->whereBetween('sold_at', [$from.' 00:00:00', $to.' 23:59:59']);
        $revenue = (float) (clone $salesBase)->sum('total');
        $cost = (float) (clone $salesBase)->sum('total_cost');
        $grossProfit = (float) (clone $salesBase)->sum('profit');
        $salesCount = (clone $salesBase)->count();
        $discounts = (float) (clone $salesBase)->sum('discount');

        $expenses = (float) Expense::query()->whereBetween('expense_date', [$from, $to])->sum('amount');
        $purchases = (float) Purchase::query()->whereBetween('order_date', [$from, $to])->where('status', '!=', 'cancelled')->sum('total');

        $salesByDay = (clone $salesBase)->get(['sold_at', 'total', 'profit'])
            ->groupBy(fn ($s) => $s->sold_at->toDateString())
            ->map(fn ($rows, $date) => ['date' => $date, 'total' => round((float) $rows->sum('total'), 2), 'profit' => round((float) $rows->sum('profit'), 2)])
            ->sortKeys()->values();

        $salesByProduct = SaleItem::query()
            ->join('sales', 'sales.id', '=', 'sale_items.sale_id')
            ->where('sales.status', 'completed')
            ->whereBetween('sales.sold_at', [$from.' 00:00:00', $to.' 23:59:59'])
            ->selectRaw('sale_items.product_name as name, SUM(sale_items.quantity) as qty, SUM(sale_items.total) as revenue, SUM(sale_items.quantity * sale_items.purchase_price) as cost')
            ->groupBy('sale_items.product_name')
            ->orderByDesc('revenue')
            ->limit(50)->get();

        $salesByCategory = SaleItem::query()
            ->join('sales', 'sales.id', '=', 'sale_items.sale_id')
            ->leftJoin('products', 'products.id', '=', 'sale_items.product_id')
            ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
            ->where('sales.status', 'completed')
            ->whereBetween('sales.sold_at', [$from.' 00:00:00', $to.' 23:59:59'])
            ->selectRaw("COALESCE(categories.name, 'Non classé') as name, SUM(sale_items.quantity) as qty, SUM(sale_items.total) as revenue")
            ->groupByRaw("COALESCE(categories.name, 'Non classé')")->orderByDesc('revenue')->get();

        $salesByCashier = Sale::query()
            ->join('users', 'users.id', '=', 'sales.user_id')
            ->where('sales.status', 'completed')
            ->whereBetween('sales.sold_at', [$from.' 00:00:00', $to.' 23:59:59'])
            ->selectRaw('users.name as name, COUNT(*) as count, SUM(sales.total) as revenue, SUM(sales.profit) as profit')
            ->groupBy('users.name')->orderByDesc('revenue')->get();

        $expensesByCategory = Expense::query()
            ->join('expense_categories', 'expense_categories.id', '=', 'expenses.expense_category_id')
            ->whereBetween('expense_date', [$from, $to])
            ->selectRaw('expense_categories.name as name, SUM(expenses.amount) as total, COUNT(*) as count')
            ->groupBy('expense_categories.name')->orderByDesc('total')->get();

        $stockByCategory = Product::query()
            ->join('categories', 'categories.id', '=', 'products.category_id')
            ->selectRaw('categories.name as name, SUM(products.stock_quantity) as qty, SUM(products.stock_quantity * products.purchase_price) as value')
            ->groupBy('categories.name')->orderByDesc('value')->get();

        $expiring = Product::query()->active()
            ->whereNotNull('expiration_date')
            ->whereDate('expiration_date', '<=', now()->addDays(60))
            ->orderBy('expiration_date')
            ->get(['id', 'name', 'barcode', 'stock_quantity', 'expiration_date']);

        $slowMoving = Product::query()->active()
            ->where('stock_quantity', '>', 0)
            ->whereNotExists(function ($q) use ($from, $to) {
                $q->select(DB::raw(1))->from('sale_items')
                    ->join('sales', 'sales.id', '=', 'sale_items.sale_id')
                    ->whereColumn('sale_items.product_id', 'products.id')
                    ->where('sales.status', 'completed')
                    ->whereBetween('sales.sold_at', [$from.' 00:00:00', $to.' 23:59:59']);
            })
            ->orderByDesc('stock_quantity')
            ->limit(25)->get(['id', 'name', 'stock_quantity', 'selling_price']);

        $supplierBalances = Supplier::query()->where('balance', '>', 0)
            ->orderByDesc('balance')->get(['id', 'name', 'balance']);

        $cashSessions = CashRegisterSession::query()->with(['register:id,name', 'user:id,name'])
            ->where('status', 'closed')
            ->whereBetween('closed_at', [$from.' 00:00:00', $to.' 23:59:59'])
            ->orderByDesc('closed_at')->get();

        return Inertia::render('reports/index', [
            'filters' => ['from' => $from, 'to' => $to],
            'canFinancial' => $canFinancial,
            'summary' => [
                'revenue' => $revenue,
                'cost' => $canFinancial ? $cost : null,
                'gross_profit' => $canFinancial ? $grossProfit : null,
                'expenses' => $canFinancial ? $expenses : null,
                'net_result' => $canFinancial ? round($grossProfit - $expenses, 2) : null,
                'sales_count' => $salesCount,
                'average_basket' => $salesCount > 0 ? round($revenue / $salesCount, 2) : 0,
                'discounts' => $canFinancial ? $discounts : null,
                'purchases' => $canFinancial ? $purchases : null,
            ],
            'salesByDay' => $salesByDay,
            'salesByProduct' => $salesByProduct,
            'salesByCategory' => $salesByCategory,
            'salesByCashier' => $salesByCashier,
            'expensesByCategory' => $expensesByCategory,
            'stockByCategory' => $stockByCategory,
            'expiring' => $expiring,
            'slowMoving' => $slowMoving,
            'supplierBalances' => $supplierBalances,
            'cashSessions' => $cashSessions,
        ]);
    }

    public function export(Request $request)
    {
        [$from, $to] = $this->range($request);
        $type = $request->query('type', 'sales');

        $rows = [];
        $headers = [];

        switch ($type) {
            case 'products':
                $headers = ['Produit', 'Quantité', 'Chiffre d\'affaires', 'Coût', 'Marge'];
                $rows = SaleItem::query()->join('sales', 'sales.id', '=', 'sale_items.sale_id')
                    ->where('sales.status', 'completed')->whereBetween('sales.sold_at', [$from.' 00:00:00', $to.' 23:59:59'])
                    ->selectRaw('sale_items.product_name as name, SUM(sale_items.quantity) as qty, SUM(sale_items.total) as revenue, SUM(sale_items.quantity * sale_items.purchase_price) as cost')
                    ->groupBy('sale_items.product_name')->orderByDesc('revenue')->get()
                    ->map(fn ($r) => [$r->name, $r->qty, $r->revenue, $r->cost, round((float) $r->revenue - (float) $r->cost, 2)]);
                break;
            case 'expenses':
                $headers = ['Date', 'Catégorie', 'Description', 'Montant', 'Paiement', 'Utilisateur'];
                $rows = Expense::query()->with(['category:id,name', 'user:id,name'])->whereBetween('expense_date', [$from, $to])->get()
                    ->map(fn ($e) => [$e->expense_date?->format('d/m/Y'), $e->category?->name, $e->description, $e->amount, $e->payment_method, $e->user?->name]);
                break;
            case 'purchases':
                $headers = ['Référence', 'Date', 'Fournisseur', 'Statut', 'Total', 'Payé', 'Reste'];
                $rows = Purchase::query()->with('supplier:id,name')->whereBetween('order_date', [$from, $to])->get()
                    ->map(fn ($p) => [$p->reference, $p->order_date?->format('d/m/Y'), $p->supplier?->name, $p->status, $p->total, $p->paid_amount, $p->due_amount]);
                break;
            case 'stock':
                $headers = ['Produit', 'Code-barres', 'Stock', 'Prix achat', 'Valeur achat', 'Prix vente', 'Valeur vente'];
                $rows = Product::query()->orderBy('name')->get()
                    ->map(fn ($p) => [$p->name, $p->barcode, $p->stock_quantity, $p->purchase_price, round((float) $p->stock_quantity * (float) $p->purchase_price, 2), $p->selling_price, round((float) $p->stock_quantity * (float) $p->selling_price, 2)]);
                break;
            default:
                $headers = ['Référence', 'Date', 'Caissier', 'Total', 'Coût', 'Marge', 'Statut', 'Paiement'];
                $rows = Sale::query()->with('user:id,name')->whereBetween('sold_at', [$from.' 00:00:00', $to.' 23:59:59'])->orderBy('sold_at')->get()
                    ->map(fn ($s) => [$s->reference, $s->sold_at?->format('d/m/Y H:i'), $s->user?->name, $s->total, $s->total_cost, $s->profit, $s->status, $s->payment_method]);
        }

        return HttpResponse::streamDownload(function () use ($headers, $rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, $headers, ';');
            foreach ($rows as $row) {
                fputcsv($out, $row, ';');
            }
            fclose($out);
        }, "rapport-{$type}-{$from}-{$to}.csv", ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function range(Request $request): array
    {
        $from = $request->filled('from') ? Carbon::parse($request->query('from'))->toDateString() : now()->startOfMonth()->toDateString();
        $to = $request->filled('to') ? Carbon::parse($request->query('to'))->toDateString() : now()->toDateString();

        return [$from, $to];
    }
}
