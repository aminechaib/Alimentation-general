<?php

namespace App\Http\Controllers;

use App\Models\ExpenseCategory;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ExpenseCategoryController extends Controller
{
    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate(['name' => ['required', 'string', 'max:80', 'unique:expense_categories,name']]);
        ExpenseCategory::create($data + ['is_active' => true]);

        return back()->with('success', 'Catégorie de dépense créée.');
    }

    public function update(Request $request, ExpenseCategory $expenseCategory): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:80', Rule::unique('expense_categories', 'name')->ignore($expenseCategory->id)],
            'is_active' => ['boolean'],
        ]);
        $expenseCategory->update($data);

        return back()->with('success', 'Catégorie mise à jour.');
    }

    public function destroy(ExpenseCategory $expenseCategory): RedirectResponse
    {
        if ($expenseCategory->expenses()->exists()) {
            return back()->with('error', 'Catégorie utilisée par des dépenses.');
        }
        $expenseCategory->delete();

        return back()->with('success', 'Catégorie supprimée.');
    }
}
