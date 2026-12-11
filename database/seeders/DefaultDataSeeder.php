<?php

namespace Database\Seeders;

use App\Models\CashRegister;
use App\Models\Category;
use App\Models\ExpenseCategory;
use App\Models\Setting;
use App\Models\Unit;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class DefaultDataSeeder extends Seeder
{
    public function run(): void
    {
        $units = [
            ['name' => 'Pièce', 'symbol' => 'pcs', 'allows_fraction' => false],
            ['name' => 'Kilogramme', 'symbol' => 'kg', 'allows_fraction' => true],
            ['name' => 'Gramme', 'symbol' => 'g', 'allows_fraction' => true],
            ['name' => 'Litre', 'symbol' => 'L', 'allows_fraction' => true],
            ['name' => 'Millilitre', 'symbol' => 'ml', 'allows_fraction' => true],
            ['name' => 'Boîte', 'symbol' => 'bte', 'allows_fraction' => false],
            ['name' => 'Carton', 'symbol' => 'ctn', 'allows_fraction' => false],
            ['name' => 'Pack', 'symbol' => 'pack', 'allows_fraction' => false],
        ];
        foreach ($units as $unit) {
            Unit::firstOrCreate(['name' => $unit['name']], $unit);
        }

        $categories = ['Boissons', 'Produits laitiers', 'Épicerie', 'Conserves', 'Produits ménagers', 'Hygiène', 'Confiserie', 'Fruits et légumes', 'Non classé'];
        foreach ($categories as $name) {
            Category::firstOrCreate(['slug' => Str::slug($name)], ['name' => $name, 'is_active' => true]);
        }

        foreach (['Électricité', 'Eau', 'Loyer', 'Transport', 'Maintenance', 'Salaires', 'Divers'] as $name) {
            ExpenseCategory::firstOrCreate(['name' => $name], ['is_active' => true]);
        }

        CashRegister::firstOrCreate(['name' => 'Caisse 1'], ['is_active' => true]);

        $settings = [
            'shop_name' => 'Alimentation Générale',
            'shop_address' => '',
            'shop_phone' => '',
            'shop_email' => '',
            'currency' => 'DZD',
            'vat_rate' => '0',
            'receipt_footer' => 'Merci de votre visite',
            'receipt_width' => '80',
            'allow_negative_stock' => '0',
            'low_stock_threshold' => '0',
        ];
        foreach ($settings as $key => $value) {
            Setting::firstOrCreate(['key' => $key], ['value' => $value]);
        }
    }
}
