<?php

namespace App\Services;

use App\Models\CashRegister;
use App\Models\CashRegisterSession;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CashRegisterService
{
    public function open(int $registerId, float $openingBalance, ?int $userId = null): CashRegisterSession
    {
        $userId ??= auth()->id();

        return DB::transaction(function () use ($registerId, $openingBalance, $userId) {
            $register = CashRegister::query()->lockForUpdate()->findOrFail($registerId);

            if ($register->sessions()->where('status', 'open')->exists()) {
                throw ValidationException::withMessages(['cash_register_id' => 'Cette caisse possède déjà une session ouverte.']);
            }

            $session = CashRegisterSession::create([
                'cash_register_id' => $register->id,
                'user_id' => $userId,
                'opening_balance' => $openingBalance,
                'expected_cash' => $openingBalance,
                'status' => 'open',
                'opened_at' => now(),
            ]);

            $session->movements()->create([
                'type' => 'opening',
                'amount' => $openingBalance,
                'description' => 'Fond de caisse initial',
                'user_id' => $userId,
            ]);

            ActivityLogger::log('cash.opened', $session, 'Ouverture caisse '.$register->name, ['opening_balance' => $openingBalance]);

            return $session;
        });
    }

    public function close(CashRegisterSession $session, float $countedCash, ?string $notes = null, ?int $userId = null): CashRegisterSession
    {
        $userId ??= auth()->id();

        if (! $session->isOpen()) {
            throw ValidationException::withMessages(['session' => 'Cette session est déjà clôturée.']);
        }

        return DB::transaction(function () use ($session, $countedCash, $notes, $userId) {
            $expected = round((float) $session->movements()->sum('amount'), 2);

            $session->update([
                'expected_cash' => $expected,
                'counted_cash' => $countedCash,
                'difference' => round($countedCash - $expected, 2),
                'status' => 'closed',
                'closed_at' => now(),
                'closing_notes' => $notes,
            ]);

            ActivityLogger::log('cash.closed', $session, 'Clôture caisse', [
                'expected' => $expected,
                'counted' => $countedCash,
                'difference' => round($countedCash - $expected, 2),
            ]);

            return $session->fresh();
        });
    }

    public function move(CashRegisterSession $session, string $type, float $signedAmount, ?string $description = null, ?int $userId = null): void
    {
        if (! $session->isOpen()) {
            throw ValidationException::withMessages(['session' => 'La session de caisse est fermée.']);
        }

        $session->movements()->create([
            'type' => $type,
            'amount' => round($signedAmount, 2),
            'description' => $description,
            'user_id' => $userId ?? auth()->id(),
        ]);

        ActivityLogger::log('cash.movement.'.$type, $session, $description, ['amount' => $signedAmount]);
    }
}
