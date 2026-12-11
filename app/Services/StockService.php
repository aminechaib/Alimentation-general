<?php

namespace App\Services;

use App\Models\Product;
use App\Models\StockMovement;
use Illuminate\Database\Eloquent\Model;

class StockService
{
    /**
     * Apply a signed stock delta to an already-locked product and record the movement.
     * The caller is responsible for DB::transaction + lockForUpdate.
     */
    public function record(
        Product $product,
        float $delta,
        string $type,
        ?string $reason = null,
        ?Model $reference = null,
        ?float $unitCost = null,
        ?int $userId = null,
    ): StockMovement {
        $previous = (float) $product->stock_quantity;
        $new = round($previous + $delta, 3);

        $product->stock_quantity = $new;
        $product->save();

        return StockMovement::create([
            'product_id' => $product->id,
            'type' => $type,
            'quantity' => round($delta, 3),
            'previous_quantity' => $previous,
            'new_quantity' => $new,
            'unit_cost' => $unitCost,
            'reference_type' => $reference?->getMorphClass(),
            'reference_id' => $reference?->getKey(),
            'reason' => $reason,
            'user_id' => $userId ?? auth()->id(),
        ]);
    }

    public function setQuantity(Product $product, float $newQuantity, string $type, ?string $reason = null, ?int $userId = null): StockMovement
    {
        return $this->record($product, $newQuantity - (float) $product->stock_quantity, $type, $reason, null, null, $userId);
    }
}
