<?php

namespace App\Services;

use App\Models\CashRegisterSession;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\Setting;
use App\Support\Reference;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SaleService
{
    public function __construct(private StockService $stock)
    {
    }

    /**
     * Create a completed sale atomically: snapshot prices, deduct stock,
     * record movements, payments and cash movements.
     *
     * @param  array{items: array<int, array<string, mixed>>, discount?: float, payments?: array<int, array<string, mixed>>, customer_id?: int|null, cash_register_session_id?: int|null, notes?: string|null, sold_at?: string|null, draft_id?: int|null}  $data
     */
    public function create(array $data, ?int $userId = null): Sale
    {
        $userId ??= auth()->id();
        $user = auth()->user();

        $discountEnabled = (string) Setting::get('allow_discount', '0') === '1';
        $canDiscount = $discountEnabled && ($user?->can('sales.discount') ?? false);
        $allowNegative = (string) Setting::get('allow_negative_stock', '0') === '1';

        return DB::transaction(function () use ($data, $userId, $canDiscount, $allowNegative) {
            $draft = $this->resolveDraft($data, $userId);

            $items = collect($data['items'] ?? []);
            if ($items->isEmpty()) {
                throw ValidationException::withMessages(['items' => 'Le panier est vide.']);
            }

            $productIds = $items->pluck('product_id')->filter()->unique()->values();
            $products = Product::query()->whereIn('id', $productIds)->lockForUpdate()->get()->keyBy('id');

            $subtotal = 0.0;
            $lineDiscountTotal = 0.0;
            $totalCost = 0.0;
            $prepared = [];

            foreach ($items as $index => $item) {
                $product = $products->get($item['product_id'] ?? null);
                if (! $product || ! $product->is_active) {
                    throw ValidationException::withMessages(["items.$index" => 'Produit introuvable ou archivé.']);
                }

                $quantity = (float) ($item['quantity'] ?? 0);
                if ($quantity <= 0) {
                    throw ValidationException::withMessages(["items.$index" => 'La quantité doit être supérieure à zéro.']);
                }

                $unitPrice = (float) $product->selling_price;
                if ($canDiscount && isset($item['unit_price']) && (float) $item['unit_price'] >= 0) {
                    $unitPrice = (float) $item['unit_price'];
                }

                $lineDiscount = $canDiscount ? max(0, (float) ($item['discount'] ?? 0)) : 0.0;
                $lineSubtotal = round($unitPrice * $quantity, 2);
                $lineTotal = round($lineSubtotal - $lineDiscount, 2);
                if ($lineTotal < 0) {
                    throw ValidationException::withMessages(["items.$index" => 'La remise dépasse le montant de la ligne.']);
                }

                if (! $allowNegative && (float) $product->stock_quantity - $quantity < -0.0001) {
                    throw ValidationException::withMessages([
                        "items.$index" => "Stock insuffisant pour {$product->name} (disponible: {$product->stock_quantity}).",
                    ]);
                }

                $subtotal += $lineSubtotal;
                $lineDiscountTotal += $lineDiscount;
                $totalCost += (float) $product->purchase_price * $quantity;

                $prepared[] = [
                    'product' => $product,
                    'quantity' => $quantity,
                    'unit_price' => $unitPrice,
                    'purchase_price' => (float) $product->purchase_price,
                    'discount' => $lineDiscount,
                    'total' => $lineTotal,
                ];
            }

            $globalDiscount = $canDiscount ? max(0, (float) ($data['discount'] ?? 0)) : 0.0;
            $discount = round($lineDiscountTotal + $globalDiscount, 2);
            $subtotal = round($subtotal, 2);
            $total = round($subtotal - $discount, 2);
            if ($total < 0) {
                throw ValidationException::withMessages(['discount' => 'La remise globale dépasse le total.']);
            }

            $payments = collect($data['payments'] ?? [])->filter(fn ($p) => (float) ($p['amount'] ?? 0) > 0);
            $paid = round((float) $payments->sum(fn ($p) => (float) $p['amount']), 2);

            $customer = null;
            if (! empty($data['customer_id'])) {
                $customer = Customer::query()->lockForUpdate()->find($data['customer_id']);
            }

            if ($payments->isEmpty() && $total > 0 && ! $customer) {
                $payments = collect([['method' => 'cash', 'amount' => $total]]);
                $paid = $total;
            }

            if ($paid < $total - 0.0001 && ! $customer) {
                throw ValidationException::withMessages(['payments' => 'Le montant payé est insuffisant (vente à crédit réservée aux clients enregistrés).']);
            }

            $methods = $payments->pluck('method')->unique()->values();
            $paymentMethod = $methods->count() > 1 ? 'mixed' : ($methods->first() ?: 'cash');
            if ($paid < $total - 0.0001) {
                $paymentMethod = $methods->isEmpty() || $methods->count() === 1 && $methods->first() === 'credit' ? 'credit' : 'mixed';
            }

            $soldAt = isset($data['sold_at']) ? Carbon::parse($data['sold_at']) : now();
            $sale = $draft ?? new Sale();
            $sale->fill([
                'reference' => $sale->reference ?: Reference::next('VTE', Sale::class, $soldAt),
                'user_id' => $userId,
                'customer_id' => $customer?->id,
                'cash_register_session_id' => $data['cash_register_session_id'] ?? null,
                'subtotal' => $subtotal,
                'discount' => $discount,
                'total' => $total,
                'paid_amount' => max($paid, 0),
                'change_amount' => max(0, round($paid - $total, 2)),
                'payment_method' => $paymentMethod,
                'status' => 'completed',
                'total_cost' => round($totalCost, 2),
                'profit' => round($total - $totalCost, 2),
                'notes' => $data['notes'] ?? null,
                'sold_at' => $soldAt,
            ]);
            $sale->save();

            $sale->items()->delete();
            $sale->payments()->delete();

            foreach ($prepared as $row) {
                /** @var Product $product */
                $product = $row['product'];

                SaleItem::create([
                    'sale_id' => $sale->id,
                    'product_id' => $product->id,
                    'product_name' => $product->name,
                    'barcode' => $product->barcode,
                    'unit_label' => $product->unit?->symbol,
                    'quantity' => $row['quantity'],
                    'unit_price' => $row['unit_price'],
                    'purchase_price' => $row['purchase_price'],
                    'discount' => $row['discount'],
                    'total' => $row['total'],
                ]);

                $this->stock->record(
                    $product,
                    -1 * $row['quantity'],
                    'sale',
                    'Vente '.$sale->reference,
                    $sale,
                    $row['purchase_price'],
                    $userId,
                );
            }

            foreach ($payments as $payment) {
                $sale->payments()->create([
                    'amount' => (float) $payment['amount'],
                    'method' => $payment['method'] ?? 'cash',
                    'reference' => $payment['reference'] ?? null,
                    'user_id' => $userId,
                    'paid_at' => $soldAt,
                ]);
            }

            $remaining = round($total - $paid, 2);
            if ($remaining > 0.0001 && $customer) {
                $customer->balance = round((float) $customer->balance + $remaining, 2);
                $customer->save();
                $sale->payments()->create([
                    'amount' => $remaining,
                    'method' => 'credit',
                    'user_id' => $userId,
                    'paid_at' => $soldAt,
                ]);
            }

            $this->recordCash($sale, $payments, $userId);

            ActivityLogger::log('sale.created', $sale, 'Vente '.$sale->reference, [
                'total' => $total,
                'items' => count($prepared),
            ]);

            return $sale->fresh(['items', 'payments', 'user', 'customer']);
        });
    }

    /**
     * @param  array{items?: array<int, array<string, mixed>>, discount?: float, customer_id?: int|null, cash_register_session_id?: int|null, notes?: string|null, draft_id?: int|null}  $data
     */
    public function saveDraft(array $data, ?int $userId = null, ?Sale $draft = null): Sale
    {
        $userId ??= auth()->id();
        $user = auth()->user();
        $discountEnabled = (string) Setting::get('allow_discount', '0') === '1';
        $canDiscount = $discountEnabled && ($user?->can('sales.discount') ?? false);

        return DB::transaction(function () use ($data, $userId, $canDiscount, $draft) {
            if (! $draft && ! empty($data['draft_id'])) {
                $draft = Sale::query()->whereKey($data['draft_id'])->lockForUpdate()->first();
            }
            if ($draft && $draft->status !== 'draft') {
                throw ValidationException::withMessages(['draft_id' => 'Cette vente n\'est plus un brouillon.']);
            }
            if ($draft && $userId && $draft->user_id !== $userId && ! (auth()->user()?->can('sales.view_all') ?? false)) {
                abort(403);
            }

            $items = collect($data['items'] ?? []);
            $productIds = $items->pluck('product_id')->filter()->unique()->values();
            $products = $productIds->isEmpty() ? collect() : Product::query()->whereIn('id', $productIds)->get()->keyBy('id');

            $subtotal = 0.0;
            $discountTotal = 0.0;
            $prepared = [];
            foreach ($items as $item) {
                $product = $products->get($item['product_id'] ?? null);
                if (! $product || ! $product->is_active) {
                    continue;
                }
                $quantity = (float) ($item['quantity'] ?? 0);
                if ($quantity <= 0) {
                    continue;
                }
                $unitPrice = (float) $product->selling_price;
                if ($canDiscount && isset($item['unit_price']) && (float) $item['unit_price'] >= 0) {
                    $unitPrice = (float) $item['unit_price'];
                }
                $lineDiscount = $canDiscount ? max(0, (float) ($item['discount'] ?? 0)) : 0.0;
                $lineSubtotal = round($unitPrice * $quantity, 2);
                $lineTotal = max(0, round($lineSubtotal - $lineDiscount, 2));
                $subtotal += $lineSubtotal;
                $discountTotal += $lineDiscount;
                $prepared[] = [
                    'product' => $product,
                    'quantity' => $quantity,
                    'unit_price' => $unitPrice,
                    'purchase_price' => (float) $product->purchase_price,
                    'discount' => $lineDiscount,
                    'total' => $lineTotal,
                ];
            }

            $globalDiscount = $canDiscount ? max(0, (float) ($data['discount'] ?? 0)) : 0.0;
            $discount = round($discountTotal + $globalDiscount, 2);
            $subtotal = round($subtotal, 2);
            $total = max(0, round($subtotal - $discount, 2));

            $sale = $draft ?? new Sale();
            $sale->fill([
                'reference' => $sale->reference ?: Reference::next('VTE', Sale::class),
                'user_id' => $sale->user_id ?: $userId,
                'customer_id' => $data['customer_id'] ?? null,
                'cash_register_session_id' => $data['cash_register_session_id'] ?? null,
                'subtotal' => $subtotal,
                'discount' => $discount,
                'total' => $total,
                'paid_amount' => 0,
                'change_amount' => 0,
                'payment_method' => 'cash',
                'status' => 'draft',
                'total_cost' => 0,
                'profit' => 0,
                'notes' => $data['notes'] ?? null,
                'sold_at' => $sale->sold_at ?? now(),
            ]);
            $sale->save();

            $sale->items()->delete();
            foreach ($prepared as $row) {
                $product = $row['product'];
                SaleItem::create([
                    'sale_id' => $sale->id,
                    'product_id' => $product->id,
                    'product_name' => $product->name,
                    'barcode' => $product->barcode,
                    'unit_label' => $product->unit?->symbol,
                    'quantity' => $row['quantity'],
                    'unit_price' => $row['unit_price'],
                    'purchase_price' => $row['purchase_price'],
                    'discount' => $row['discount'],
                    'total' => $row['total'],
                ]);
            }

            return $sale->fresh(['items.product:id,name,barcode,selling_price,wholesale_price,stock_quantity,unit_id,category_id,is_active', 'items.product.unit:id,symbol', 'items.product.category:id,name', 'customer:id,name,balance,credit_limit']);
        });
    }

    public function discardDraft(Sale $sale, ?int $userId = null): void
    {
        $userId ??= auth()->id();
        if ($sale->status !== 'draft') {
            throw ValidationException::withMessages(['sale' => 'Seul un brouillon peut être supprimé.']);
        }
        if ($sale->user_id !== $userId && ! (auth()->user()?->can('sales.view_all') ?? false)) {
            abort(403);
        }
        $sale->items()->delete();
        $sale->forceDelete();
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function resolveDraft(array $data, ?int $userId): ?Sale
    {
        if (empty($data['draft_id'])) {
            return null;
        }

        $draft = Sale::query()->whereKey($data['draft_id'])->lockForUpdate()->first();
        if (! $draft || $draft->status !== 'draft') {
            throw ValidationException::withMessages(['draft_id' => 'Le brouillon de vente est introuvable.']);
        }
        if ($userId && $draft->user_id !== $userId && ! (auth()->user()?->can('sales.view_all') ?? false)) {
            abort(403);
        }

        return $draft;
    }

    public function cancel(Sale $sale, string $reason, ?int $userId = null): Sale
    {
        if ($sale->status !== 'completed') {
            throw ValidationException::withMessages(['sale' => 'Seule une vente finalisée peut être annulée.']);
        }

        return DB::transaction(function () use ($sale, $reason, $userId) {
            foreach ($sale->items()->with('product')->get() as $item) {
                if ($item->product) {
                    $product = Product::query()->lockForUpdate()->find($item->product_id);
                    if ($product) {
                        $this->stock->record($product, (float) $item->quantity, 'customer_return', 'Annulation '.$sale->reference, $sale, (float) $item->purchase_price, $userId);
                    }
                }
            }

            if ($sale->customer && (float) $sale->paid_amount < (float) $sale->total) {
                $sale->customer->decrement('balance', (float) $sale->total - (float) $sale->paid_amount);
            }

            $sale->update(['status' => 'cancelled', 'notes' => trim(($sale->notes ? $sale->notes.' | ' : '').'Annulée: '.$reason)]);

            if ($sale->cash_register_session_id) {
                $session = CashRegisterSession::find($sale->cash_register_session_id);
                if ($session && $session->isOpen()) {
                    $cash = (float) $sale->payments()->where('method', 'cash')->sum('amount') - (float) $sale->change_amount;
                    if ($cash != 0.0) {
                        $session->movements()->create([
                            'type' => 'refund',
                            'amount' => -1 * $cash,
                            'reference_type' => $sale->getMorphClass(),
                            'reference_id' => $sale->id,
                            'description' => 'Annulation '.$sale->reference,
                            'user_id' => $userId ?? auth()->id(),
                        ]);
                    }
                }
            }

            ActivityLogger::log('sale.cancelled', $sale, 'Annulation '.$sale->reference, ['reason' => $reason]);

            return $sale->fresh();
        });
    }

    private function recordCash(Sale $sale, $payments, ?int $userId): void
    {
        if (! $sale->cash_register_session_id) {
            return;
        }

        $session = CashRegisterSession::query()->lockForUpdate()->find($sale->cash_register_session_id);
        if (! $session || ! $session->isOpen()) {
            throw ValidationException::withMessages(['cash_register_session_id' => 'La session de caisse est fermée.']);
        }

        $cash = (float) $payments->where('method', 'cash')->sum(fn ($p) => (float) $p['amount']);
        $cash -= (float) $sale->change_amount;
        if ($cash == 0.0) {
            return;
        }

        $session->movements()->create([
            'type' => 'sale',
            'amount' => round($cash, 2),
            'reference_type' => $sale->getMorphClass(),
            'reference_id' => $sale->id,
            'description' => 'Vente '.$sale->reference,
            'user_id' => $userId,
        ]);
    }
}
