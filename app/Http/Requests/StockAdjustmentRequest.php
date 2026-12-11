<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StockAdjustmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'product_id' => ['required', 'exists:products,id'],
            'type' => ['required', 'in:increase,decrease,damage,expiry,count'],
            'quantity' => ['required', 'numeric'],
            'reason' => ['nullable', 'string', 'max:500'],
        ];
    }
}
