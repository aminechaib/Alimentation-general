<?php

namespace App\Http\Controllers;

use App\Http\Requests\CashCloseRequest;
use App\Http\Requests\CashMovementRequest;
use App\Http\Requests\CashOpenRequest;
use App\Models\CashRegister;
use App\Models\CashRegisterSession;
use App\Services\CashRegisterService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class CashRegisterController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();
        $canViewAll = $user->can('cash.view_all');

        $sessions = CashRegisterSession::query()
            ->with(['register:id,name', 'user:id,name'])
            ->when(! $canViewAll, fn ($q) => $q->where('user_id', $user->id))
            ->latest('opened_at')
            ->paginate(15);

        return Inertia::render('cash/index', [
            'registers' => CashRegister::query()->with('sessions', fn ($q) => $q->where('status', 'open')->with('user:id,name'))->get(),
            'sessions' => $sessions,
            'myOpenSession' => CashRegisterSession::query()->where('status', 'open')->where('user_id', $user->id)->with('register:id,name')->first(),
            'canViewAll' => $canViewAll,
        ]);
    }

    public function show(CashRegisterSession $session): Response
    {
        $this->authorizeSession($session);

        return Inertia::render('cash/show', [
            'session' => $session->load(['register:id,name', 'user:id,name', 'movements.user:id,name']),
            'sales' => $session->sales()->withCount('items')->latest('sold_at')->get(),
            'expenses' => \App\Models\Expense::query()->where('cash_register_session_id', $session->id)->get(),
            'canManage' => $session->isOpen() && (request()->user()->can('cash.view_all') || $session->user_id === request()->user()->id),
        ]);
    }

    public function open(CashOpenRequest $request, CashRegisterService $service): RedirectResponse
    {
        $service->open($request->integer('cash_register_id'), (float) $request->input('opening_balance'), $request->user()->id);

        return back()->with('success', 'Caisse ouverte.');
    }

    public function close(CashCloseRequest $request, CashRegisterSession $session, CashRegisterService $service): RedirectResponse
    {
        $this->authorizeSession($session);
        $service->close($session, (float) $request->input('counted_cash'), $request->input('closing_notes'), $request->user()->id);

        return back()->with('success', 'Caisse clôturée.');
    }

    public function movement(CashMovementRequest $request, CashRegisterSession $session, CashRegisterService $service): RedirectResponse
    {
        $this->authorizeSession($session);
        $amount = (float) $request->input('amount');
        $signed = $request->input('type') === 'withdrawal' ? -$amount : $amount;
        $service->move($session, $request->input('type'), $signed, $request->input('description'), $request->user()->id);

        return back()->with('success', 'Mouvement de caisse enregistré.');
    }

    private function authorizeSession(CashRegisterSession $session): void
    {
        $user = request()->user();
        if (! $user->can('cash.view_all') && $session->user_id !== $user->id) {
            abort(403);
        }
    }
}
