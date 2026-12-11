<?php

namespace Tests\Feature;

use App\Models\CashRegister;
use App\Models\Category;
use App\Models\Customer;
use App\Models\ExpenseCategory;
use App\Models\Product;
use App\Models\Sale;
use App\Models\Supplier;
use App\Models\Unit;
use App\Models\User;
use App\Services\SaleService;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class StoreWorkflowTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
    }

    private function userWithRole(string $role): User
    {
        $user = User::factory()->create(['is_active' => true]);
        $user->assignRole($role);

        return $user;
    }

    private function product(array $overrides = []): Product
    {
        static $i = 0;
        $i++;

        return Product::create(array_merge([
            'name' => 'Produit '.$i,
            'barcode' => 'BAR'.str_pad((string) $i, 6, '0', STR_PAD_LEFT),
            'purchase_price' => 60,
            'selling_price' => 100,
            'stock_quantity' => 10,
            'min_stock' => 1,
            'is_active' => true,
        ], $overrides));
    }

    public function test_admin_can_open_all_core_pages(): void
    {
        $admin = $this->userWithRole('admin');

        foreach ([
            '/dashboard', '/products', '/categories', '/suppliers', '/purchases', '/sales',
            '/returns', '/stock', '/expenses', '/cash', '/customers', '/reports',
            '/users', '/roles', '/settings', '/settings/units', '/activity-logs', '/pos',
        ] as $uri) {
            $this->actingAs($admin)->get($uri)->assertOk();
        }
    }

    public function test_cashier_cannot_access_user_management(): void
    {
        $cashier = $this->userWithRole('cashier');

        $this->actingAs($cashier)->get('/users')->assertForbidden();
        $this->actingAs($cashier)->get('/settings')->assertForbidden();
    }

    public function test_product_can_be_created_and_barcode_must_be_unique(): void
    {
        $admin = $this->userWithRole('admin');
        $category = Category::create(['name' => 'Épicerie', 'slug' => 'epicerie']);
        $unit = Unit::create(['name' => 'Pièce', 'symbol' => 'pcs', 'allows_fraction' => false]);

        $payload = [
            'name' => 'Riz 5kg',
            'barcode' => '1234567890123',
            'category_id' => $category->id,
            'unit_id' => $unit->id,
            'purchase_price' => 400,
            'selling_price' => 500,
            'stock_quantity' => 5,
            'min_stock' => 2,
            'is_active' => true,
        ];

        $this->actingAs($admin)->post('/products', $payload)->assertRedirect();

        $product = Product::where('barcode', '1234567890123')->firstOrFail();
        $this->assertSame('Riz 5kg', $product->name);
        $this->assertEquals(5, (float) $product->stock_quantity);
        $this->assertDatabaseHas('stock_movements', ['product_id' => $product->id, 'type' => 'initial']);

        $this->actingAs($admin)
            ->post('/products', array_merge($payload, ['name' => 'Autre']))
            ->assertSessionHasErrors('barcode');
    }

    public function test_pos_checkout_deducts_stock_and_records_sale(): void
    {
        $admin = $this->userWithRole('admin');
        $product = $this->product(['stock_quantity' => 10]);

        $response = $this->actingAs($admin)->postJson('/pos/checkout', [
            'items' => [['product_id' => $product->id, 'quantity' => 2]],
            'payments' => [['method' => 'cash', 'amount' => 200]],
        ]);

        $response->assertCreated();
        $response->assertJsonPath('sale.total', '200.00');

        $this->assertEquals(8, (float) $product->fresh()->stock_quantity);
        $this->assertDatabaseHas('sales', ['status' => 'completed', 'total' => 200]);
        $this->assertDatabaseHas('stock_movements', ['product_id' => $product->id, 'type' => 'sale', 'quantity' => -2]);
    }

    public function test_checkout_defaults_to_cash_when_no_payment_given(): void
    {
        $admin = $this->userWithRole('admin');
        $product = $this->product(['stock_quantity' => 3]);

        $this->actingAs($admin)
            ->postJson('/pos/checkout', [
                'items' => [['product_id' => $product->id, 'quantity' => 1]],
            ])
            ->assertCreated()
            ->assertJsonPath('sale.payment_method', 'cash')
            ->assertJsonPath('sale.paid_amount', '100.00');

        $this->assertEquals(2, (float) $product->fresh()->stock_quantity);
        $this->assertDatabaseHas('payments', ['method' => 'cash', 'amount' => 100]);
    }

    public function test_admin_can_toggle_zero_stock_sales(): void
    {
        $admin = $this->userWithRole('admin');
        $product = $this->product(['stock_quantity' => 0]);

        $this->actingAs($admin)->postJson('/pos/allow-negative-stock', ['allow' => true])->assertOk();
        $this->assertDatabaseHas('settings', ['key' => 'allow_negative_stock', 'value' => '1']);

        $this->actingAs($admin)
            ->postJson('/pos/checkout', [
                'items' => [['product_id' => $product->id, 'quantity' => 1]],
                'payments' => [['method' => 'cash', 'amount' => 100]],
            ])
            ->assertCreated();

        $this->assertEquals(-1, (float) $product->fresh()->stock_quantity);

        $this->actingAs($admin)->postJson('/pos/allow-negative-stock', ['allow' => false])->assertOk();
        $this->assertDatabaseHas('settings', ['key' => 'allow_negative_stock', 'value' => '0']);

        $other = $this->product(['stock_quantity' => 0]);

        $this->actingAs($admin)
            ->postJson('/pos/checkout', [
                'items' => [['product_id' => $other->id, 'quantity' => 1]],
                'payments' => [['method' => 'cash', 'amount' => 100]],
            ])
            ->assertStatus(422);
    }

    public function test_cashier_cannot_toggle_zero_stock_sales(): void
    {
        $cashier = $this->userWithRole('cashier');

        $this->actingAs($cashier)->postJson('/pos/allow-negative-stock', ['allow' => true])->assertForbidden();
    }

    public function test_checkout_rejects_insufficient_stock(): void
    {
        $admin = $this->userWithRole('admin');
        $product = $this->product(['stock_quantity' => 1]);

        $this->actingAs($admin)
            ->postJson('/pos/checkout', [
                'items' => [['product_id' => $product->id, 'quantity' => 3]],
                'payments' => [['method' => 'cash', 'amount' => 300]],
            ])
            ->assertStatus(422);

        $this->assertEquals(1, (float) $product->fresh()->stock_quantity);
        $this->assertDatabaseCount('sales', 0);
    }

    public function test_purchase_receive_increases_stock(): void
    {
        $admin = $this->userWithRole('admin');
        $supplier = Supplier::create(['name' => 'Grossiste', 'is_active' => true]);
        $product = $this->product(['stock_quantity' => 0]);

        $this->actingAs($admin)->post('/purchases', [
            'supplier_id' => $supplier->id,
            'order_date' => now()->toDateString(),
            'status' => 'ordered',
            'items' => [
                ['product_id' => $product->id, 'quantity' => 12, 'unit_cost' => 55],
            ],
        ])->assertRedirect();

        $purchase = \App\Models\Purchase::firstOrFail();
        $this->assertEquals(0, (float) $product->fresh()->stock_quantity);

        $this->actingAs($admin)->post("/purchases/{$purchase->id}/receive")->assertRedirect();

        $this->assertSame('received', $purchase->fresh()->status);
        $this->assertEquals(12, (float) $product->fresh()->stock_quantity);
        $this->assertDatabaseHas('stock_movements', ['product_id' => $product->id, 'type' => 'purchase_receive']);
    }

    public function test_cancelling_a_sale_restores_stock(): void
    {
        $admin = $this->userWithRole('admin');
        $product = $this->product(['stock_quantity' => 10]);

        $sale = app(SaleService::class)->create([
            'items' => [['product_id' => $product->id, 'quantity' => 4]],
            'payments' => [['method' => 'cash', 'amount' => 400]],
        ], $admin->id);

        $this->assertEquals(6, (float) $product->fresh()->stock_quantity);

        $this->actingAs($admin)
            ->post("/sales/{$sale->id}/cancel", ['reason' => 'Erreur de saisie'])
            ->assertRedirect();

        $this->assertSame('cancelled', $sale->fresh()->status);
        $this->assertEquals(10, (float) $product->fresh()->stock_quantity);
    }

    public function test_return_restocks_product(): void
    {
        $admin = $this->userWithRole('admin');
        $product = $this->product(['stock_quantity' => 10]);

        $sale = app(SaleService::class)->create([
            'items' => [['product_id' => $product->id, 'quantity' => 4]],
            'payments' => [['method' => 'cash', 'amount' => 400]],
        ], $admin->id);

        $item = $sale->items()->firstOrFail();

        $this->actingAs($admin)->post('/returns', [
            'sale_id' => $sale->id,
            'refund_method' => 'cash',
            'reason' => 'Produit défectueux',
            'items' => [['sale_item_id' => $item->id, 'quantity' => 1, 'restock' => true]],
        ])->assertRedirect();

        $this->assertEquals(7, (float) $product->fresh()->stock_quantity);
        $this->assertDatabaseCount('returns', 1);
        $this->assertSame('partially_refunded', $sale->fresh()->status);
    }

    public function test_cash_register_can_be_opened_and_closed(): void
    {
        $admin = $this->userWithRole('admin');
        $register = CashRegister::create(['name' => 'Caisse 1', 'is_active' => true]);

        $this->actingAs($admin)->post('/cash/open', [
            'cash_register_id' => $register->id,
            'opening_balance' => 5000,
        ])->assertRedirect();

        $session = $register->sessions()->firstOrFail();
        $this->assertSame('open', $session->status);

        $this->actingAs($admin)->post("/cash/{$session->id}/close", [
            'counted_cash' => 5000,
        ])->assertRedirect();

        $session->refresh();
        $this->assertSame('closed', $session->status);
        $this->assertEquals(0, (float) $session->difference);
    }

    public function test_expense_can_be_recorded(): void
    {
        $admin = $this->userWithRole('admin');
        $category = ExpenseCategory::create(['name' => 'Loyer', 'is_active' => true]);

        $this->actingAs($admin)->post('/expenses', [
            'expense_category_id' => $category->id,
            'description' => 'Loyer décembre',
            'amount' => 30000,
            'payment_method' => 'cash',
            'expense_date' => now()->toDateString(),
        ])->assertRedirect();

        $this->assertDatabaseHas('expenses', ['description' => 'Loyer décembre', 'amount' => 30000]);
    }

    public function test_customer_credit_is_tracked_on_partial_payment(): void
    {
        $admin = $this->userWithRole('admin');
        $product = $this->product(['stock_quantity' => 5]);
        $customer = Customer::create(['name' => 'Ali', 'credit_limit' => 10000, 'balance' => 0, 'is_active' => true]);

        $this->actingAs($admin)->postJson('/pos/checkout', [
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 40]],
            'customer_id' => $customer->id,
        ])->assertCreated();

        $this->assertEquals(60, (float) $customer->fresh()->balance);
        $this->assertDatabaseHas('sales', ['customer_id' => $customer->id, 'payment_method' => 'mixed']);
    }
}
