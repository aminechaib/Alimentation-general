<?php

use App\Http\Controllers\ActivityLogController;
use App\Http\Controllers\CashRegisterController;
use App\Http\Controllers\CategoryController;
use App\Http\Controllers\CustomerController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\ExpenseCategoryController;
use App\Http\Controllers\ExpenseController;
use App\Http\Controllers\PosController;
use App\Http\Controllers\ProductController;
use App\Http\Controllers\PurchaseController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\ReturnController;
use App\Http\Controllers\RoleController;
use App\Http\Controllers\SaleController;
use App\Http\Controllers\SettingController;
use App\Http\Controllers\StockController;
use App\Http\Controllers\SupplierController;
use App\Http\Controllers\UnitController;
use App\Http\Controllers\UserController;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return auth()->check()
        ? redirect()->route('dashboard')
        : redirect()->route('login');
})->name('home');

Route::middleware(['auth'])->group(function () {
    Route::get('dashboard', [DashboardController::class, 'index'])->name('dashboard');

    // Point de vente
    Route::middleware('can:sales.pos')->group(function () {
        Route::get('pos', [PosController::class, 'index'])->name('pos.index');
        Route::get('pos/products', [PosController::class, 'products'])->name('pos.products');
        Route::get('pos/lookup', [PosController::class, 'lookup'])->name('pos.lookup');
        Route::post('pos/checkout', [PosController::class, 'checkout'])->name('pos.checkout');
        Route::post('pos/drafts', [PosController::class, 'saveDraft'])->name('pos.drafts.save');
        Route::delete('pos/drafts/{sale}', [PosController::class, 'destroyDraft'])->name('pos.drafts.destroy');
    });

    Route::post('pos/allow-negative-stock', [PosController::class, 'toggleNegativeStock'])
        ->name('pos.allow-negative-stock')
        ->middleware(['can:sales.pos', 'can:settings.manage']);

    // Produits
    Route::get('products', [ProductController::class, 'index'])->name('products.index')->middleware('can:products.view');
    Route::get('products/search', [ProductController::class, 'searchJson'])->name('products.search')->middleware('can:products.view');
    Route::get('products/export', [ProductController::class, 'export'])->name('products.export')->middleware('can:products.view');
    Route::get('products/{product}', [ProductController::class, 'show'])->name('products.show')->middleware('can:products.view');
    Route::post('products', [ProductController::class, 'store'])->name('products.store')->middleware('can:products.create');
    Route::post('products/import', [ProductController::class, 'import'])->name('products.import')->middleware('can:products.create');
    Route::put('products/{product}', [ProductController::class, 'update'])->name('products.update')->middleware('can:products.update');
    Route::delete('products/{product}', [ProductController::class, 'destroy'])->name('products.destroy')->middleware('can:products.delete');
    Route::post('products/{id}/restore', [ProductController::class, 'restore'])->name('products.restore')->middleware('can:products.update');
    Route::post('products/{product}/adjust-stock', [ProductController::class, 'adjustStock'])->name('products.adjust-stock')->middleware('can:stock.adjust');

    // Catégories
    Route::get('categories', [CategoryController::class, 'index'])->name('categories.index')->middleware('can:categories.manage');
    Route::post('categories', [CategoryController::class, 'store'])->name('categories.store')->middleware('can:categories.manage');
    Route::put('categories/{category}', [CategoryController::class, 'update'])->name('categories.update')->middleware('can:categories.manage');
    Route::delete('categories/{category}', [CategoryController::class, 'destroy'])->name('categories.destroy')->middleware('can:categories.manage');

    // Fournisseurs
    Route::get('suppliers', [SupplierController::class, 'index'])->name('suppliers.index')->middleware('can:suppliers.view');
    Route::get('suppliers/{supplier}', [SupplierController::class, 'show'])->name('suppliers.show')->middleware('can:suppliers.view');
    Route::post('suppliers', [SupplierController::class, 'store'])->name('suppliers.store')->middleware('can:suppliers.manage');
    Route::put('suppliers/{supplier}', [SupplierController::class, 'update'])->name('suppliers.update')->middleware('can:suppliers.manage');
    Route::delete('suppliers/{supplier}', [SupplierController::class, 'destroy'])->name('suppliers.destroy')->middleware('can:suppliers.manage');

    // Achats
    Route::get('purchases', [PurchaseController::class, 'index'])->name('purchases.index')->middleware('can:purchases.view');
    Route::get('purchases/create', [PurchaseController::class, 'create'])->name('purchases.create')->middleware('can:purchases.create');
    Route::get('purchases/products-search', [PurchaseController::class, 'searchProducts'])->name('purchases.products-search')->middleware('can:purchases.view');
    Route::get('purchases/{purchase}', [PurchaseController::class, 'show'])->name('purchases.show')->middleware('can:purchases.view');
    Route::post('purchases', [PurchaseController::class, 'store'])->name('purchases.store')->middleware('can:purchases.create');
    Route::post('purchases/{purchase}/receive', [PurchaseController::class, 'receive'])->name('purchases.receive')->middleware('can:purchases.receive');
    Route::post('purchases/{purchase}/pay', [PurchaseController::class, 'pay'])->name('purchases.pay')->middleware('can:purchases.manage');
    Route::post('purchases/{purchase}/cancel', [PurchaseController::class, 'cancel'])->name('purchases.cancel')->middleware('can:purchases.manage');

    // Ventes
    Route::get('sales', [SaleController::class, 'index'])->name('sales.index')->middleware('can:sales.view');
    Route::get('sales/export', [SaleController::class, 'export'])->name('sales.export')->middleware('can:sales.view');
    Route::get('sales/{sale}', [SaleController::class, 'show'])->name('sales.show')->middleware('can:sales.view');
    Route::get('sales/{sale}/receipt', [SaleController::class, 'receipt'])->name('sales.receipt')->middleware('can:sales.view');
    Route::post('sales/{sale}/cancel', [SaleController::class, 'cancel'])->name('sales.cancel')->middleware('can:sales.cancel');

    // Retours
    Route::get('returns', [ReturnController::class, 'index'])->name('returns.index')->middleware('can:returns.view');
    Route::post('returns', [ReturnController::class, 'store'])->name('returns.store')->middleware('can:returns.create');

    // Stock
    Route::get('stock', [StockController::class, 'index'])->name('stock.index')->middleware('can:stock.view');
    Route::get('stock/export', [StockController::class, 'export'])->name('stock.export')->middleware('can:stock.view');

    // Dépenses
    Route::get('expenses', [ExpenseController::class, 'index'])->name('expenses.index')->middleware('can:expenses.view');
    Route::post('expenses', [ExpenseController::class, 'store'])->name('expenses.store')->middleware('can:expenses.create');
    Route::delete('expenses/{expense}', [ExpenseController::class, 'destroy'])->name('expenses.destroy')->middleware('can:expenses.manage');
    Route::post('expense-categories', [ExpenseCategoryController::class, 'store'])->name('expense-categories.store')->middleware('can:expenses.manage');
    Route::put('expense-categories/{expenseCategory}', [ExpenseCategoryController::class, 'update'])->name('expense-categories.update')->middleware('can:expenses.manage');
    Route::delete('expense-categories/{expenseCategory}', [ExpenseCategoryController::class, 'destroy'])->name('expense-categories.destroy')->middleware('can:expenses.manage');

    // Caisse
    Route::get('cash', [CashRegisterController::class, 'index'])->name('cash.index')->middleware('can:cash.view');
    Route::get('cash/{session}', [CashRegisterController::class, 'show'])->name('cash.show')->middleware('can:cash.view');
    Route::post('cash/open', [CashRegisterController::class, 'open'])->name('cash.open')->middleware('can:cash.open');
    Route::post('cash/{session}/close', [CashRegisterController::class, 'close'])->name('cash.close')->middleware('can:cash.close');
    Route::post('cash/{session}/movement', [CashRegisterController::class, 'movement'])->name('cash.movement')->middleware('can:cash.deposit');

    // Clients
    Route::get('customers', [CustomerController::class, 'index'])->name('customers.index')->middleware('can:customers.view');
    Route::get('customers/{customer}', [CustomerController::class, 'show'])->name('customers.show')->middleware('can:customers.view');
    Route::post('customers', [CustomerController::class, 'store'])->name('customers.store')->middleware('can:customers.manage');
    Route::put('customers/{customer}', [CustomerController::class, 'update'])->name('customers.update')->middleware('can:customers.manage');
    Route::delete('customers/{customer}', [CustomerController::class, 'destroy'])->name('customers.destroy')->middleware('can:customers.manage');
    Route::post('customers/{customer}/payments', [CustomerController::class, 'addPayment'])->name('customers.payments.store')->middleware('can:customers.manage');

    // Rapports
    Route::get('reports', [ReportController::class, 'index'])->name('reports.index')->middleware('can:reports.view');
    Route::get('reports/export', [ReportController::class, 'export'])->name('reports.export')->middleware('can:reports.view');

    // Utilisateurs & rôles
    Route::resource('users', UserController::class)->except(['create', 'show', 'edit'])->middleware('can:users.manage');
    Route::post('users/{user}/toggle', [UserController::class, 'toggle'])->name('users.toggle')->middleware('can:users.manage');
    Route::get('roles', [RoleController::class, 'index'])->name('roles.index')->middleware('can:roles.manage');
    Route::put('roles/{role}', [RoleController::class, 'update'])->name('roles.update')->middleware('can:roles.manage');

    // Paramètres
    Route::get('settings', [SettingController::class, 'index'])->name('settings.index')->middleware('can:settings.manage');
    Route::put('settings', [SettingController::class, 'update'])->name('settings.update')->middleware('can:settings.manage');
    Route::get('settings/units', [UnitController::class, 'index'])->name('units.index')->middleware('can:settings.manage');
    Route::post('settings/units', [UnitController::class, 'store'])->name('units.store')->middleware('can:settings.manage');
    Route::put('settings/units/{unit}', [UnitController::class, 'update'])->name('units.update')->middleware('can:settings.manage');
    Route::delete('settings/units/{unit}', [UnitController::class, 'destroy'])->name('units.destroy')->middleware('can:settings.manage');

    // Journal d'activité
    Route::get('activity-logs', [ActivityLogController::class, 'index'])->name('activity-logs.index')->middleware('can:logs.view');
});

require __DIR__.'/settings.php';
require __DIR__.'/auth.php';
