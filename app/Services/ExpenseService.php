<?php

namespace App\Services;

use App\Models\CashRegisterSession;
use App\Models\Expense;
use Illuminate\Support\Facades\DB;

class ExpenseService
{
    /**
     * @param  array{expense_category_id:int, description:string, amount:float, payment_method:string, expense_date:string, cash_register_session_id?:int|null, attachment_path?:string|null}  $data
     */
    public function create(array $data, ?int $userId = null): Expense
    {
        $userId ??= auth()->id();

        return DB::transaction(function () use ($data, $userId) {
            $expense = Expense::create([
                'expense_category_id' => $data['expense_category_id'],
                'description' => $data['description'],
                'amount' => $data['amount'],
                'payment_method' => $data['payment_method'],
                'expense_date' => $data['expense_date'],
                'user_id' => $userId,
                'cash_register_session_id' => $data['cash_register_session_id'] ?? null,
                'attachment_path' => $data['attachment_path'] ?? null,
            ]);

            if ($data['payment_method'] === 'cash' && ! empty($data['cash_register_session_id'])) {
                $session = CashRegisterSession::query()->lockForUpdate()->find($data['cash_register_session_id']);
                if ($session && $session->isOpen()) {
                    $session->movements()->create([
                        'type' => 'expense',
                        'amount' => -1 * (float) $data['amount'],
                        'reference_type' => $expense->getMorphClass(),
                        'reference_id' => $expense->id,
                        'description' => 'Dépense: '.$data['description'],
                        'user_id' => $userId,
                    ]);
                }
            }

            ActivityLogger::log('expense.created', $expense, 'Dépense: '.$expense->description, ['amount' => (float) $expense->amount]);

            return $expense;
        });
    }
}
