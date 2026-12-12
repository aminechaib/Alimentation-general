<?php

namespace App\Services;

use App\Models\Product;
use App\Models\Purchase;
use App\Models\PurchaseItem;
use App\Models\Supplier;
use App\Support\Reference;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PurchaseService
{
    public function __construct(private StockService $stock)
    {
    }

    /**
     * @param  array{supplier_id:int, order_date:string, items:array, discount?:float, paid_amount?:float, notes?:string, status?:string}  $data
     */
    public function create(array $data, ?int $userId = null): Purchase
    {
        $userId ??= auth()->id();

        return DB::transaction(function () use ($data, $userId) {
            $items = collect($data['items'] ?? []);
            if ($items->isEmpty()) {
                throw ValidationException::withMessages(['items' => 'Ajoutez au moins un produit.']);
            }

            $subtotal = 0.0;
            $prepared = [];
            foreach ($items as $index => $item) {
                $product = Product::find($item['product_id'] ?? null);
                if (! $product) {
                    throw ValidationException::withMessages(["items.$index" => 'Produit introuvable.']);
                }
                $quantity = (float) ($item['quantity'] ?? 0);
                $unitCost = (float) ($item['unit_cost'] ?? 0);
                $sellingPrice = array_key_exists('selling_price', $item) && $item['selling_price'] !== null && $item['selling_price'] !== ''
                    ? (float) $item['selling_price']
                    : null;
                $lineDiscount = max(0, (float) ($item['discount'] ?? 0));
                if ($quantity <= 0) {
                    throw ValidationException::withMessages(["items.$index" => 'Quantité invalide.']);
                }
                if ($unitCost < 0) {
                    throw ValidationException::withMessages(["items.$index" => 'Prix d\'achat invalide.']);
                }
                if ($sellingPrice !== null && $sellingPrice < 0) {
                    throw ValidationException::withMessages(["items.$index" => 'Prix de vente invalide.']);
                }
                $lineSubtotal = round($quantity * $unitCost, 2);
                $lineTotal = round($lineSubtotal - $lineDiscount, 2);
                if ($lineTotal < 0) {
                    throw ValidationException::withMessages(["items.$index" => 'Remise supérieure au montant.']);
                }
                $subtotal += $lineSubtotal;
                $prepared[] = compact('product', 'quantity', 'unitCost', 'sellingPrice', 'lineDiscount', 'lineTotal');
            }

            $globalDiscount = max(0, (float) ($data['discount'] ?? 0));
            $subtotal = round($subtotal, 2);
            $total = round($subtotal - $globalDiscount, 2);
            if ($total < 0) {
                throw ValidationException::withMessages(['discount' => 'Remise supérieure au total.']);
            }
            $paid = max(0, min((float) ($data['paid_amount'] ?? 0), $total));

            $purchase = Purchase::create([
                'reference' => Reference::next('ACH', Purchase::class),
                'supplier_id' => $data['supplier_id'],
                'user_id' => $userId,
                'status' => $data['status'] ?? 'ordered',
                'order_date' => $data['order_date'] ?? now()->toDateString(),
                'subtotal' => $subtotal,
                'discount' => $globalDiscount,
                'total' => $total,
                'paid_amount' => $paid,
                'due_amount' => round($total - $paid, 2),
                'notes' => $data['notes'] ?? null,
            ]);

            foreach ($prepared as $row) {
                PurchaseItem::create([
                    'purchase_id' => $purchase->id,
                    'product_id' => $row['product']->id,
                    'quantity' => $row['quantity'],
                    'received_quantity' => 0,
                    'unit_cost' => $row['unitCost'],
                    'selling_price' => $row['sellingPrice'],
                    'discount' => $row['lineDiscount'],
                    'total' => $row['lineTotal'],
                ]);
            }

            if ($paid > 0) {
                $purchase->payments()->create([
                    'amount' => $paid,
                    'method' => $data['payment_method'] ?? 'cash',
                    'user_id' => $userId,
                    'paid_at' => now(),
                ]);
                $supplier = Supplier::find($data['supplier_id']);
                if ($supplier && $paid < $total) {
                    $supplier->increment('balance', $total - $paid);
                }
            } elseif ($total > 0) {
                Supplier::whereKey($data['supplier_id'])->increment('balance', $total);
            }

            ActivityLogger::log('purchase.created', $purchase, 'Achat '.$purchase->reference, ['total' => $total]);

            return $purchase->fresh(['items.product', 'supplier', 'user']);
        });
    }

    /**
     * Receive all (or selected) remaining quantities. Stock only increases here.
     *
     * @param  array<int,float>|null  $quantities  keyed by purchase_item id
     */
    public function receive(Purchase $purchase, ?array $quantities = null, ?int $userId = null): Purchase
    {
        $userId ??= auth()->id();

        if (in_array($purchase->status, ['received', 'cancelled'], true)) {
            throw ValidationException::withMessages(['purchase' => 'Cet achat est déjà réceptionné ou annulé.']);
        }

        return DB::transaction(function () use ($purchase, $quantities, $userId) {
            $items = $purchase->items()->with('product')->lockForUpdate()->get();

            foreach ($items as $item) {
                $remaining = (float) $item->quantity - (float) $item->received_quantity;
                $toReceive = $quantities === null
                    ? $remaining
                    : min($remaining, (float) ($quantities[$item->id] ?? 0));

                if ($toReceive <= 0) {
                    continue;
                }

                $product = Product::query()->lockForUpdate()->find($item->product_id);
                if (! $product) {
                    continue;
                }

                $this->stock->record(
                    $product,
                    $toReceive,
                    'purchase_receive',
                    'Réception '.$purchase->reference,
                    $purchase,
                    (float) $item->unit_cost,
                    $userId,
                );

                $updates = ['purchase_price' => (float) $item->unit_cost];
                if ($item->selling_price !== null) {
                    $updates['selling_price'] = (float) $item->selling_price;
                }
                $product->update($updates);

                $item->received_quantity = (float) $item->received_quantity + $toReceive;
                $item->save();
            }

            $allReceived = $purchase->items()->whereColumn('received_quantity', '<', 'quantity')->count() === 0;
            $purchase->update([
                'status' => $allReceived ? 'received' : 'partially_received',
                'received_at' => now(),
            ]);

            ActivityLogger::log('purchase.received', $purchase, 'Réception '.$purchase->reference);

            return $purchase->fresh(['items.product', 'supplier']);
        });
    }

    public function pay(Purchase $purchase, float $amount, string $method, ?int $userId = null): Purchase
    {
        return DB::transaction(function () use ($purchase, $amount, $method, $userId) {
            $due = (float) $purchase->due_amount;
            $amount = max(0, min($amount, $due));
            if ($amount <= 0) {
                throw ValidationException::withMessages(['amount' => 'Montant invalide.']);
            }

            $purchase->payments()->create([
                'amount' => $amount,
                'method' => $method,
                'user_id' => $userId ?? auth()->id(),
                'paid_at' => now(),
            ]);

            $purchase->paid_amount = (float) $purchase->paid_amount + $amount;
            $purchase->due_amount = round($due - $amount, 2);
            $purchase->save();

            $purchase->supplier?->decrement('balance', $amount);

            ActivityLogger::log('purchase.paid', $purchase, 'Paiement '.$purchase->reference, ['amount' => $amount]);

            return $purchase->fresh();
        });
    }
}
