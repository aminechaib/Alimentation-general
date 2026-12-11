<?php

namespace App\Services;

use App\Models\Product;
use App\Models\ReturnItem;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Support\Reference;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ReturnService
{
    public function __construct(private StockService $stock)
    {
    }

    /**
     * @param  array<int, array{sale_item_id:int, quantity:float, restock?:bool}>  $items
     */
    public function createForSale(Sale $sale, array $items, ?string $reason, string $refundMethod = 'cash', ?int $userId = null): SaleReturn
    {
        $userId ??= auth()->id();

        if ($sale->status === 'cancelled') {
            throw ValidationException::withMessages(['sale' => 'Cette vente est annulée.']);
        }

        return DB::transaction(function () use ($sale, $items, $reason, $refundMethod, $userId) {
            $sale->loadMissing('items');
            $alreadyReturned = ReturnItem::query()
                ->whereIn('sale_item_id', $sale->items->pluck('id'))
                ->selectRaw('sale_item_id, SUM(quantity) as qty')
                ->groupBy('sale_item_id')
                ->pluck('qty', 'sale_item_id');

            $return = SaleReturn::create([
                'reference' => Reference::next('RET', SaleReturn::class),
                'sale_id' => $sale->id,
                'type' => 'customer',
                'reason' => $reason,
                'total' => 0,
                'user_id' => $userId,
            ]);

            $total = 0.0;
            $count = 0;

            foreach ($items as $index => $row) {
                $saleItem = $sale->items->firstWhere('id', $row['sale_item_id'] ?? null);
                if (! $saleItem) {
                    throw ValidationException::withMessages(["items.$index" => 'Ligne de vente introuvable.']);
                }

                $quantity = (float) ($row['quantity'] ?? 0);
                $already = (float) ($alreadyReturned[$saleItem->id] ?? 0);
                $remaining = (float) $saleItem->quantity - $already;
                if ($quantity <= 0) {
                    throw ValidationException::withMessages(["items.$index" => 'Quantité invalide.']);
                }
                if ($quantity - $remaining > 0.0001) {
                    throw ValidationException::withMessages(["items.$index" => "Quantité retournée supérieure au restant retournable ({$remaining})."]);
                }

                $restock = (bool) ($row['restock'] ?? true);
                $lineTotal = round($quantity * (float) $saleItem->unit_price, 2);
                $total += $lineTotal;
                $count++;

                ReturnItem::create([
                    'return_id' => $return->id,
                    'sale_item_id' => $saleItem->id,
                    'product_id' => $saleItem->product_id,
                    'quantity' => $quantity,
                    'unit_price' => $saleItem->unit_price,
                    'total' => $lineTotal,
                    'restock' => $restock,
                ]);

                if ($restock && $saleItem->product_id) {
                    $product = Product::query()->lockForUpdate()->find($saleItem->product_id);
                    if ($product) {
                        $this->stock->record($product, $quantity, 'customer_return', 'Retour '.$return->reference, $return, (float) $saleItem->purchase_price, $userId);
                    }
                }
            }

            if ($count === 0) {
                throw ValidationException::withMessages(['items' => 'Aucun article à retourner.']);
            }

            $return->update(['total' => round($total, 2)]);

            $saleReturned = (float) ReturnItem::whereIn('sale_item_id', $sale->items->pluck('id'))->sum('quantity');
            $saleQty = (float) $sale->items->sum('quantity');
            $sale->update(['status' => $saleReturned + 0.0001 >= $saleQty ? 'refunded' : 'partially_refunded']);

            $return->payments = null;

            if ($refundMethod === 'cash' && $sale->cash_register_session_id) {
                $session = $sale->session;
                if ($session && $session->isOpen()) {
                    $session->movements()->create([
                        'type' => 'refund',
                        'amount' => -1 * round($total, 2),
                        'reference_type' => $return->getMorphClass(),
                        'reference_id' => $return->id,
                        'description' => 'Remboursement '.$return->reference,
                        'user_id' => $userId,
                    ]);
                }
            }

            if ($sale->customer && $sale->payment_method === 'credit') {
                $sale->customer->decrement('balance', round($total, 2));
            }

            ActivityLogger::log('return.created', $return, 'Retour '.$return->reference, ['total' => $total]);

            return $return->fresh(['items.product', 'sale', 'user']);
        });
    }
}
