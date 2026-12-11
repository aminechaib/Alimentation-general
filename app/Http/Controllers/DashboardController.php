<?php

namespace App\Http\Controllers;

use App\Models\CashRegisterSession;
use App\Models\Expense;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\Sale;
use App\Models\SaleItem;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();
        $canFinancial = $user->can('reports.financial');
        $today = now()->toDateString();

        $baseToday = Sale::query()->where('status', 'completed')->whereDate('sold_at', $today);
        $todaySales = (clone $baseToday)->sum('total');
        $todayCount = (clone $baseToday)->count();
        $todayProfit = (clone $baseToday)->sum('profit');

        $stockValue = (float) Product::query()->selectRaw('COALESCE(SUM(stock_quantity * purchase_price),0) as v')->value('v');
        $lowStockCount = Product::query()->active()->whereColumn('stock_quantity', '<=', 'min_stock')->where('stock_quantity', '>', 0)->count();
        $outOfStockCount = Product::query()->active()->where('stock_quantity', '<=', 0)->count();
        $expensesToday = (float) Expense::query()->whereDate('expense_date', $today)->sum('amount');

        $bestSellers = SaleItem::query()
            ->selectRaw('product_name, SUM(quantity) as qty, SUM(total) as revenue')
            ->whereHas('sale', fn ($q) => $q->where('status', 'completed')->where('sold_at', '>=', now()->subDays(30)))
            ->groupBy('product_name')
            ->orderByDesc('qty')
            ->limit(5)
            ->get();

        $recentSales = Sale::query()
            ->with(['user:id,name', 'customer:id,name'])
            ->where('status', 'completed')
            ->latest('sold_at')
            ->limit(8)
            ->get(['id', 'reference', 'total', 'payment_method', 'user_id', 'customer_id', 'sold_at']);

        $recentPurchases = Purchase::query()
            ->with(['supplier:id,name'])
            ->latest()
            ->limit(5)
            ->get(['id', 'reference', 'total', 'status', 'supplier_id', 'order_date']);

        $lowStock = Product::query()->active()
            ->whereColumn('stock_quantity', '<=', 'min_stock')
            ->orderBy('stock_quantity')
            ->limit(6)
            ->get(['id', 'name', 'stock_quantity', 'min_stock', 'unit_id'])
            ->load('unit:id,symbol');

        $outOfStock = Product::query()->active()->where('stock_quantity', '<=', 0)
            ->orderBy('name')->limit(6)->get(['id', 'name', 'stock_quantity']);

        $dailyStart = now()->subDays(13)->startOfDay();
        $dailySales = Sale::query()->where('status', 'completed')->where('sold_at', '>=', $dailyStart)
            ->get(['sold_at', 'total'])
            ->groupBy(fn ($s) => $s->sold_at->toDateString())
            ->map(fn ($rows, $date) => ['date' => $date, 'total' => round((float) $rows->sum('total'), 2)]);

        $daily = collect(range(13, 0))->map(function ($i) use ($dailySales) {
            $date = now()->subDays($i)->toDateString();

            return ['date' => $date, 'label' => now()->subDays($i)->format('d/m'), 'total' => (float) ($dailySales[$date]['total'] ?? 0)];
        })->values();

        $monthStart = now()->startOfMonth()->subMonths(11);
        $monthlySales = Sale::query()->where('status', 'completed')->where('sold_at', '>=', $monthStart)
            ->get(['sold_at', 'total'])
            ->groupBy(fn ($s) => $s->sold_at->format('Y-m'))
            ->map(fn ($rows) => round((float) $rows->sum('total'), 2));

        $monthly = collect(range(11, 0))->map(function ($i) use ($monthlySales) {
            $month = now()->startOfMonth()->subMonths($i);

            return ['month' => $month->format('Y-m'), 'label' => $month->translatedFormat('M Y'), 'total' => (float) ($monthlySales[$month->format('Y-m')] ?? 0)];
        })->values();

        $openSessions = CashRegisterSession::query()->where('status', 'open')
            ->with(['register:id,name', 'user:id,name'])
            ->get();

        return Inertia::render('dashboard', [
            'canFinancial' => $canFinancial,
            'stats' => [
                'today_sales' => (float) $todaySales,
                'today_count' => $todayCount,
                'today_profit' => $canFinancial ? (float) $todayProfit : null,
                'stock_value' => $canFinancial ? $stockValue : null,
                'low_stock_count' => $lowStockCount,
                'out_of_stock_count' => $outOfStockCount,
                'expenses_today' => $canFinancial ? $expensesToday : null,
                'net_today' => $canFinancial ? round((float) $todayProfit - $expensesToday, 2) : null,
            ],
            'bestSellers' => $bestSellers,
            'recentSales' => $recentSales,
            'recentPurchases' => $recentPurchases,
            'lowStock' => $lowStock,
            'outOfStock' => $outOfStock,
            'dailySales' => $daily,
            'monthlySales' => $monthly,
            'openSessions' => $openSessions,
        ]);
    }
}
