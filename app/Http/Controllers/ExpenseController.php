<?php

namespace App\Http\Controllers;

use App\Http\Requests\ExpenseRequest;
use App\Models\CashRegisterSession;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Services\ActivityLogger;
use App\Services\ExpenseService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class ExpenseController extends Controller
{
    public function index(Request $request): Response
    {
        $query = Expense::query()->with(['category:id,name', 'user:id,name']);
        if ($request->filled('from')) {
            $query->whereDate('expense_date', '>=', $request->date('from'));
        }
        if ($request->filled('to')) {
            $query->whereDate('expense_date', '<=', $request->date('to'));
        }
        if ($request->filled('expense_category_id')) {
            $query->where('expense_category_id', $request->integer('expense_category_id'));
        }

        $from = $request->date('from') ?? now()->startOfMonth();
        $to = $request->date('to') ?? now();

        return Inertia::render('expenses/index', [
            'expenses' => $query->latest('expense_date')->paginate(15)->withQueryString(),
            'categories' => ExpenseCategory::query()->orderBy('name')->get(['id', 'name']),
            'filters' => $request->only(['from', 'to', 'expense_category_id']),
            'summary' => [
                'total' => (float) Expense::query()->whereBetween('expense_date', [$from->toDateString(), $to->toDateString()])->sum('amount'),
                'count' => Expense::query()->whereBetween('expense_date', [$from->toDateString(), $to->toDateString()])->count(),
                'by_category' => Expense::query()
                    ->whereBetween('expense_date', [$from->toDateString(), $to->toDateString()])
                    ->selectRaw('expense_category_id, SUM(amount) as total')
                    ->groupBy('expense_category_id')->with('category:id,name')->get(),
            ],
            'openSessions' => CashRegisterSession::query()->where('status', 'open')->with('register:id,name')->get(),
        ]);
    }

    public function store(ExpenseRequest $request, ExpenseService $service): RedirectResponse
    {
        $data = $request->validated();
        if ($request->hasFile('attachment')) {
            $data['attachment_path'] = $request->file('attachment')->store('expenses', 'local');
        }
        unset($data['attachment']);
        $service->create($data, $request->user()->id);

        return back()->with('success', 'Dépense enregistrée.');
    }

    public function destroy(Expense $expense): RedirectResponse
    {
        if ($expense->attachment_path) {
            Storage::disk('local')->delete($expense->attachment_path);
        }
        $expense->delete();
        ActivityLogger::log('expense.deleted', $expense, 'Dépense supprimée');

        return back()->with('success', 'Dépense supprimée.');
    }
}
