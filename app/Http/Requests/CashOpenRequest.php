<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CashOpenRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'cash_register_id' => ['required', 'exists:cash_registers,id'],
            'opening_balance' => ['required', 'numeric', 'min:0'],
        ];
    }
}
