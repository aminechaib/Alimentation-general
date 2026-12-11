<?php

namespace App\Http\Controllers;

use App\Http\Requests\ProductRequest;
use App\Http\Requests\StockAdjustmentRequest;
use App\Models\Category;
use App\Models\Product;
use App\Models\StockAdjustment;
use App\Models\Unit;
use App\Services\ActivityLogger;
use App\Services\StockService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Response as HttpResponse;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class ProductController extends Controller
{
    public function index(Request $request): Response
    {
        $query = Product::query()->with(['category:id,name', 'unit:id,name,symbol']);

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('barcode', 'like', "%{$search}%")
                    ->orWhere('sku', 'like', "%{$search}%")
                    ->orWhere('brand', 'like', "%{$search}%");
            });
        }
        if ($request->filled('category_id')) {
            $query->where('category_id', $request->integer('category_id'));
        }
        match ($request->query('stock_state')) {
            'low' => $query->whereColumn('stock_quantity', '<=', 'min_stock')->where('stock_quantity', '>', 0),
            'out' => $query->where('stock_quantity', '<=', 0),
            'in' => $query->where('stock_quantity', '>', 0),
            default => null,
        };
        if ($request->boolean('archived')) {
            $query->onlyTrashed();
        }

        return Inertia::render('products/index', [
            'products' => $query->orderBy('name')->paginate(20)->withQueryString(),
            'categories' => Category::query()->orderBy('name')->get(['id', 'name']),
            'units' => Unit::query()->orderBy('name')->get(['id', 'name', 'symbol', 'allows_fraction']),
            'filters' => $request->only(['search', 'category_id', 'stock_state', 'archived']),
            'stats' => [
                'total' => Product::query()->count(),
                'low' => Product::query()->active()->whereColumn('stock_quantity', '<=', 'min_stock')->where('stock_quantity', '>', 0)->count(),
                'out' => Product::query()->active()->where('stock_quantity', '<=', 0)->count(),
                'value' => (float) Product::query()->selectRaw('COALESCE(SUM(stock_quantity * purchase_price),0) as v')->value('v'),
            ],
        ]);
    }

    public function store(ProductRequest $request, StockService $stock): \Illuminate\Http\RedirectResponse
    {
        $data = $request->validated();
        $openingStock = (float) ($data['stock_quantity'] ?? 0);
        unset($data['stock_quantity']);

        $product = DB::transaction(function () use ($data, $openingStock, $stock) {
            $product = Product::create($data + ['stock_quantity' => 0]);
            if ($openingStock > 0) {
                $stock->record($product, $openingStock, 'initial', 'Stock initial', null, (float) $product->purchase_price);
            }
            ActivityLogger::log('product.created', $product, 'Produit créé: '.$product->name);

            return $product;
        });

        return back()->with('success', 'Produit créé: '.$product->name);
    }

    public function update(ProductRequest $request, Product $product): \Illuminate\Http\RedirectResponse
    {
        $data = $request->validated();
        unset($data['stock_quantity']);
        $oldPrices = ['purchase_price' => $product->purchase_price, 'selling_price' => $product->selling_price];
        $product->update($data);
        ActivityLogger::log('product.updated', $product, 'Produit modifié: '.$product->name, ['old_prices' => $oldPrices]);

        return back()->with('success', 'Produit mis à jour.');
    }

    public function destroy(Product $product): \Illuminate\Http\RedirectResponse
    {
        $product->delete();
        ActivityLogger::log('product.archived', $product, 'Produit archivé: '.$product->name);

        return back()->with('success', 'Produit archivé.');
    }

    public function restore(int $id): \Illuminate\Http\RedirectResponse
    {
        $product = Product::onlyTrashed()->findOrFail($id);
        $product->restore();
        ActivityLogger::log('product.restored', $product, 'Produit restauré: '.$product->name);

        return back()->with('success', 'Produit restauré.');
    }

    public function show(Product $product): Response
    {
        return Inertia::render('products/show', [
            'product' => $product->load(['category:id,name', 'unit:id,name,symbol']),
            'movements' => $product->stockMovements()->with('user:id,name')->latest()->paginate(20),
            'soldLast30' => $product->saleItems()->whereHas('sale', fn ($q) => $q->where('status', 'completed')->where('sold_at', '>=', now()->subDays(30)))->sum('quantity'),
        ]);
    }

    public function adjustStock(StockAdjustmentRequest $request, StockService $stock): \Illuminate\Http\RedirectResponse
    {
        $data = $request->validated();

        DB::transaction(function () use ($data, $stock) {
            $product = Product::query()->lockForUpdate()->findOrFail($data['product_id']);
            $quantity = (float) $data['quantity'];

            $delta = match ($data['type']) {
                'increase' => abs($quantity),
                'decrease', 'damage', 'expiry' => -abs($quantity),
                'count' => $quantity - (float) $product->stock_quantity,
            };

            if ((float) $product->stock_quantity + $delta < 0) {
                abort(422, 'Le stock ne peut pas devenir négatif.');
            }

            $type = match ($data['type']) {
                'increase', 'decrease', 'count' => 'adjustment',
                'damage' => 'damage',
                'expiry' => 'expiry',
            };

            StockAdjustment::create([
                'product_id' => $product->id,
                'type' => $data['type'],
                'quantity' => $quantity,
                'reason' => $data['reason'] ?? null,
                'user_id' => auth()->id(),
            ]);

            $stock->record($product, $delta, $type, $data['reason'] ?? 'Ajustement manuel', null, (float) $product->purchase_price);
            ActivityLogger::log('stock.adjusted', $product, 'Ajustement stock: '.$product->name, ['delta' => $delta, 'type' => $data['type']]);
        });

        return back()->with('success', 'Stock ajusté.');
    }

    public function import(Request $request): \Illuminate\Http\RedirectResponse
    {
        $request->validate(['file' => ['required', 'file', 'mimes:csv,txt', 'max:10240']]);

        $handle = fopen($request->file('file')->getRealPath(), 'r');
        $first = fgets($handle) ?: '';
        $delim = substr_count($first, ';') >= substr_count($first, ',') ? ';' : ',';
        rewind($handle);
        $header = fgetcsv($handle, 0, $delim) ?: [];
        $header = array_map(fn ($h) => Str::of($h)->trim()->lower()->ascii()->toString(), $header);

        $created = 0;
        $updated = 0;
        $skipped = 0;
        $defaultCategory = Category::firstOrCreate(['slug' => 'non-classe'], ['name' => 'Non classé', 'is_active' => true]);
        $defaultUnit = Unit::firstOrCreate(['name' => 'Pièce'], ['symbol' => 'pcs', 'allows_fraction' => false]);

        DB::beginTransaction();
        try {
            while (($row = fgetcsv($handle, 0, $delim)) !== false) {
                if (count($row) < 2) {
                    $skipped++;
                    continue;
                }
                $row = array_pad($row, count($header), null);
                $record = array_combine($header, array_slice($row, 0, count($header)));
                $name = trim((string) ($record['name'] ?? $record['designation'] ?? $record['designation produit'] ?? ''));
                if ($name === '') {
                    $skipped++;
                    continue;
                }
                $barcode = trim((string) ($record['barcode'] ?? $record['code a barre'] ?? '')) ?: null;

                $product = Product::withTrashed()
                    ->when($barcode, fn ($q) => $q->where('barcode', $barcode)->orWhere('name', $name))
                    ->when(! $barcode, fn ($q) => $q->where('name', $name))
                    ->first();

                $stockValue = $record['stock_quantity'] ?? $record['stock'] ?? null;
                $payload = [
                    'name' => $name,
                    'barcode' => $barcode,
                    'sku' => ($record['sku'] ?? null) ?: null,
                    'brand' => ($record['brand'] ?? null) ?: null,
                    'purchase_price' => (float) ($record['purchase_price'] ?? $record['prix unite'] ?? 0),
                    'selling_price' => (float) ($record['selling_price'] ?? $record['prix detail'] ?? 0),
                    'wholesale_price' => (float) ($record['wholesale_price'] ?? $record['prix gros'] ?? 0) ?: null,
                    'min_stock' => (float) ($record['min_stock'] ?? $record['stock min'] ?? 0),
                    'is_active' => true,
                    'unit_id' => $defaultUnit->id,
                ];

                $categoryName = trim((string) ($record['category'] ?? ''));
                if ($categoryName !== '' && $categoryName !== '-') {
                    $category = Category::firstOrCreate(['slug' => Str::slug($categoryName)], ['name' => $categoryName, 'is_active' => true]);
                    $payload['category_id'] = $category->id;
                } else {
                    $payload['category_id'] = $defaultCategory->id;
                }

                if ($product) {
                    $product->fill($payload);
                    $product->restore();
                    $product->save();
                    $updated++;
                } else {
                    $product = Product::create($payload + ['stock_quantity' => 0]);
                    $created++;
                }

                if ($stockValue !== null && $stockValue !== '') {
                    $delta = (float) $stockValue - (float) $product->stock_quantity;
                    if (abs($delta) > 0.0001) {
                        app(StockService::class)->record($product, $delta, 'inventory', 'Import CSV', null, (float) $product->purchase_price);
                    }
                }
            }
            DB::commit();
        } catch (\Throwable $e) {
            DB::rollBack();
            report($e);

            return back()->with('error', 'Import échoué: '.$e->getMessage());
        } finally {
            fclose($handle);
        }

        ActivityLogger::log('product.imported', null, "Import produits: {$created} créés, {$updated} mis à jour");

        return back()->with('success', "Import terminé: {$created} créés, {$updated} mis à jour, {$skipped} ignorés.");
    }

    public function export(Request $request)
    {
        $rows = Product::query()->with(['category:id,name', 'unit:id,symbol'])->orderBy('name')->cursor();

        return HttpResponse::streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['name', 'barcode', 'sku', 'category', 'unit', 'purchase_price', 'selling_price', 'wholesale_price', 'stock_quantity', 'min_stock', 'expiration_date'], ';');
            foreach ($rows as $p) {
                fputcsv($out, [
                    $p->name,
                    $p->barcode,
                    $p->sku,
                    $p->category?->name,
                    $p->unit?->name,
                    $p->purchase_price,
                    $p->selling_price,
                    $p->wholesale_price,
                    $p->stock_quantity,
                    $p->min_stock,
                    $p->expiration_date?->format('Y-m-d'),
                ], ';');
            }
            fclose($out);
        }, 'produits-'.now()->format('Ymd').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function searchJson(Request $request): \Illuminate\Http\JsonResponse
    {
        $search = trim((string) $request->query('q', ''));
        $products = Product::query()->active()
            ->with('unit:id,symbol')
            ->when($search !== '', fn ($q) => $q->where(fn ($w) => $w->where('name', 'like', "%{$search}%")
                ->orWhere('barcode', 'like', "%{$search}%")
                ->orWhere('sku', 'like', "%{$search}%")))
            ->orderBy('name')->limit(25)
            ->get(['id', 'name', 'barcode', 'sku', 'purchase_price', 'selling_price', 'stock_quantity', 'unit_id']);

        return response()->json(['products' => $products]);
    }
}
