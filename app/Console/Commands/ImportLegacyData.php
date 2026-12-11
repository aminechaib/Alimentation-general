<?php

namespace App\Console\Commands;

use App\Models\Category;
use App\Models\Product;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\StockMovement;
use App\Models\Supplier;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class ImportLegacyData extends Command
{
    protected $signature = 'legacy:import {--path= : Répertoire des fichiers sources} {--skip-sales : Importer uniquement produits et fournisseurs}';

    protected $description = 'Importe les données existantes (Produit.csv, Fournisseur.csv, ventes)';

    private array $log = [];

    public function handle(): int
    {
        $path = rtrim($this->option('path') ?: base_path(), '/');
        $this->info("Import depuis: {$path}");

        DB::beginTransaction();
        try {
            $this->importSuppliers($path);
            $this->importProducts($path);
            DB::commit();
        } catch (\Throwable $e) {
            DB::rollBack();
            $this->error('Échec produits/fournisseurs: '.$e->getMessage());
            report($e);

            return self::FAILURE;
        }

        if (! $this->option('skip-sales')) {
            $this->importSales($path);
        }

        $this->writeReport();

        foreach ($this->log as $line) {
            $this->line($line);
        }

        $this->info('Import terminé. Rapport: storage/logs/legacy-import.log');

        return self::SUCCESS;
    }

    private function read(string $file): ?string
    {
        if (! is_file($file)) {
            $this->log[] = "⚠ Fichier absent: {$file}";

            return null;
        }

        return mb_convert_encoding(file_get_contents($file), 'UTF-8', 'Windows-1252');
    }

    private function importSuppliers(string $path): void
    {
        $content = $this->read($path.'/Fournisseur.csv');
        if ($content === null) {
            return;
        }

        $lines = preg_split('/\r\n|\n|\r/', $content);
        $created = 0;
        $seen = [];
        foreach ($lines as $index => $line) {
            if ($index === 0 || trim($line) === '') {
                continue;
            }
            $cols = str_getcsv($line, ';');
            $name = trim((string) ($cols[0] ?? ''));
            if ($name === '' || preg_match('/^\d{8,14}$/', $name)) {
                continue;
            }
            $key = Str::lower(Str::ascii($name));
            if (isset($seen[$key])) {
                continue;
            }
            $seen[$key] = true;

            $notes = collect([
                'Reg. Commerciale: '.($cols[3] ?? ''),
                'NIF: '.($cols[4] ?? ''),
                'NIS: '.($cols[5] ?? ''),
                'ART: '.($cols[6] ?? ''),
            ])->filter(fn ($v) => trim(substr($v, strpos($v, ':') + 1)) !== '')->implode(' | ');

            Supplier::firstOrCreate(
                ['name' => $name],
                [
                    'address' => trim((string) ($cols[1] ?? '')) ?: null,
                    'phone' => trim(str_replace('/', '', (string) ($cols[2] ?? ''))) ?: null,
                    'notes' => $notes ?: null,
                    'balance' => (float) ($cols[8] ?? 0),
                    'is_active' => true,
                ],
            );
            $created++;
        }
        $this->log[] = "✓ Fournisseurs traités: {$created}";
    }

    private function importProducts(string $path): void
    {
        $content = $this->read($path.'/Produit.csv');
        if ($content === null) {
            return;
        }

        $defaultCategory = Category::firstOrCreate(['slug' => 'non-classe'], ['name' => 'Non classé', 'is_active' => true]);
        $defaultUnit = Unit::firstOrCreate(['name' => 'Pièce'], ['symbol' => 'pcs', 'allows_fraction' => false]);

        $lines = preg_split('/\r\n|\n|\r/', $content);
        $created = 0;
        $updated = 0;
        $skipped = 0;
        $negativeClamped = 0;

        foreach ($lines as $index => $line) {
            if ($index === 0 || trim($line) === '') {
                continue;
            }
            $cols = str_getcsv($line, ';');
            if (count($cols) < 9) {
                $skipped++;
                continue;
            }

            $name = preg_replace('/\s+/', ' ', trim((string) $cols[0]));
            $barcode = trim((string) $cols[1]);
            if ($name === '' && $barcode === '') {
                $skipped++;
                continue;
            }

            $stock = (float) ($cols[8] ?? 0);
            if ($stock < 0) {
                $negativeClamped++;
                $stock = 0;
            }

            $expiration = null;
            if (! empty($cols[12])) {
                try {
                    $expiration = Carbon::parse($cols[12])->toDateString();
                } catch (\Throwable) {
                    $expiration = null;
                }
            }

            $payload = [
                'name' => $name ?: $barcode,
                'barcode' => $barcode ?: null,
                'category_id' => $defaultCategory->id,
                'unit_id' => $defaultUnit->id,
                'purchase_price' => (float) ($cols[5] ?? 0),
                'wholesale_price' => (float) ($cols[6] ?? 0) ?: null,
                'selling_price' => (float) ($cols[7] ?? 0) ?: (float) ($cols[5] ?? 0),
                'min_stock' => (float) ($cols[9] ?? 0),
                'max_stock' => (float) ($cols[10] ?? 0) ?: null,
                'expiration_date' => $expiration,
                'is_active' => true,
            ];

            $product = $barcode !== ''
                ? Product::withTrashed()->where('barcode', $barcode)->first()
                : Product::withTrashed()->where('name', $payload['name'])->first();

            $hasActivity = false;

            if ($product) {
                $product->fill($payload);
                if ($product->trashed()) {
                    $product->restore();
                }
                $hasActivity = $product->stockMovements()->where('type', '!=', 'initial')->exists();
                if (! $hasActivity) {
                    $product->stock_quantity = $stock;
                }
                $product->save();
                $updated++;
            } else {
                $product = Product::create($payload + ['stock_quantity' => $stock]);
                $created++;
            }

            if (! $hasActivity) {
                if ($stock > 0) {
                    StockMovement::updateOrCreate(
                        ['product_id' => $product->id, 'type' => 'initial'],
                        [
                            'quantity' => $stock,
                            'previous_quantity' => 0,
                            'new_quantity' => $stock,
                            'unit_cost' => $payload['purchase_price'],
                            'reason' => 'Stock initial importé',
                            'user_id' => null,
                        ],
                    );
                } else {
                    $product->stockMovements()->where('type', 'initial')->delete();
                }
            }
        }

        $this->log[] = "✓ Produits créés: {$created}, mis à jour: {$updated}, ignorés: {$skipped}";
        $this->log[] = "✓ Stocks négatifs ramenés à 0: {$negativeClamped}";
    }

    private function importSales(string $path): void
    {
        $headerContent = $this->read($path.'/Bon_Vente_Tous.csv.csv');
        $itemsContent = $this->read($path.'/Backup_799_3a.sql');
        if ($headerContent === null || $itemsContent === null) {
            return;
        }

        $this->info('Lecture des lignes de vente...');
        $linesBySale = [];
        foreach (preg_split('/\r\n|\n|\r/', $itemsContent) as $line) {
            if (trim($line) === '') {
                continue;
            }
            $cols = explode("\t", $line);
            if (count($cols) < 9) {
                continue;
            }
            $saleId = (int) $cols[1];
            $linesBySale[$saleId][] = [
                'name' => trim((string) $cols[2]),
                'barcode' => trim((string) $cols[3]),
                'unit_price' => (float) $cols[4],
                'quantity' => (float) $cols[5],
                'total' => (float) $cols[6],
                'purchase_price' => is_numeric($cols[8]) ? (float) $cols[8] : 0.0,
            ];
        }

        $users = $this->legacyUsers();
        $productByBarcode = Product::query()->whereNotNull('barcode')->pluck('id', 'barcode');
        $defaultCategory = Category::firstOrCreate(['slug' => 'non-classe'], ['name' => 'Non classé', 'is_active' => true]);
        $defaultUnit = Unit::firstOrCreate(['name' => 'Pièce'], ['symbol' => 'pcs', 'allows_fraction' => false]);

        $headerLines = preg_split('/\r\n|\n|\r/', $headerContent);
        $imported = 0;
        $skipped = 0;
        $orphanItems = 0;
        $unknownProducts = [];
        $buffer = [];

        foreach ($headerLines as $index => $line) {
            if ($index === 0 || trim($line) === '') {
                continue;
            }
            $cols = str_getcsv($line, ';');
            if (count($cols) < 10) {
                continue;
            }
            $bonId = (int) $cols[0];
            try {
                $soldAt = Carbon::createFromFormat('d/m/Y H:i:s', trim($cols[1]));
            } catch (\Throwable) {
                $skipped++;
                continue;
            }

            $status = trim($cols[7]) === 'O' ? 'cancelled' : 'completed';
            $legacyUser = trim($cols[8]);
            $userId = $users[$legacyUser] ?? $users['user adm'];

            if (Sale::where('notes', 'like', "Legacy bon #{$bonId}%")->exists() || Sale::where('reference', $this->legacyReference($soldAt, $bonId))->exists()) {
                $skipped++;
                continue;
            }

            $items = $linesBySale[$bonId] ?? [];
            if (empty($items)) {
                $orphanItems++;
                continue;
            }

            $subtotal = 0.0;
            $totalCost = 0.0;
            foreach ($items as $it) {
                $subtotal += $it['total'];
                $totalCost += $it['purchase_price'] * $it['quantity'];
            }
            $discount = (float) $cols[5];
            $total = max(0, round($subtotal - $discount, 2));
            $paid = $status === 'completed' ? (float) $cols[6] : 0.0;

            $buffer[] = function () use ($items, $bonId, $soldAt, $status, $userId, $subtotal, $totalCost, $discount, $total, $paid, $productByBarcode, $defaultCategory, $defaultUnit, &$unknownProducts) {
                $sale = Sale::create([
                    'reference' => $this->legacyReference($soldAt, $bonId),
                    'user_id' => $userId,
                    'subtotal' => round($subtotal, 2),
                    'discount' => $discount,
                    'total' => $total,
                    'paid_amount' => min($paid, $total),
                    'change_amount' => max(0, $paid - $total),
                    'payment_method' => 'cash',
                    'status' => $status,
                    'total_cost' => round($totalCost, 2),
                    'profit' => round($total - $totalCost, 2),
                    'imported_legacy' => true,
                    'notes' => "Legacy bon #{$bonId}",
                    'sold_at' => $soldAt,
                ]);

                foreach ($items as $it) {
                    $productId = $productByBarcode[$it['barcode']]
                        ?? $productByBarcode[ltrim($it['barcode'], '*')]
                        ?? null;

                    if (! $productId) {
                        $clean = ltrim($it['barcode'], '*');
                        $product = Product::firstOrCreate(
                            ['barcode' => $clean !== '' ? $clean : null],
                            [
                                'name' => $it['name'] ?: 'Produit inconnu',
                                'category_id' => $defaultCategory->id,
                                'unit_id' => $defaultUnit->id,
                                'purchase_price' => $it['purchase_price'],
                                'selling_price' => $it['unit_price'],
                                'stock_quantity' => 0,
                                'is_active' => true,
                            ],
                        );
                        $productId = $product->id;
                        $productByBarcode[$it['barcode']] = $productId;
                        $unknownProducts[] = $it['barcode'];
                    }

                    SaleItem::create([
                        'sale_id' => $sale->id,
                        'product_id' => $productId,
                        'product_name' => $it['name'] ?: 'Produit',
                        'barcode' => $it['barcode'],
                        'quantity' => $it['quantity'],
                        'unit_price' => $it['unit_price'],
                        'purchase_price' => $it['purchase_price'],
                        'discount' => 0,
                        'total' => $it['total'],
                    ]);
                }
            };
            $imported++;

            if (count($buffer) >= 200) {
                DB::transaction(function () use (&$buffer) {
                    foreach ($buffer as $job) {
                        $job();
                    }
                });
                $buffer = [];
                $this->output->write('.');
            }
        }

        if (! empty($buffer)) {
            DB::transaction(function () use (&$buffer) {
                foreach ($buffer as $job) {
                    $job();
                }
            });
        }

        $this->log[] = "✓ Ventes importées: {$imported}, ignorées/déjà présentes: {$skipped}";
        $this->log[] = "✓ Bons sans détail ignorés: {$orphanItems}";
        $this->log[] = '✓ Produits de secours créés: '.count(array_unique($unknownProducts));
        $this->log[] = '✓ Aucun mouvement de stock généré par les ventes historiques (stock courant préservé).';
    }

    private function legacyUsers(): array
    {
        $map = [
            'user adm' => ['name' => 'Administrateur (legacy)', 'email' => 'legacy.admin@alimentation.dz', 'role' => 'admin'],
            'azerty' => ['name' => 'Caissier (legacy)', 'email' => 'legacy.cashier@alimentation.dz', 'role' => 'cashier'],
        ];

        $ids = [];
        foreach ($map as $legacyName => $info) {
            $user = User::firstOrCreate(
                ['email' => $info['email']],
                ['name' => $info['name'], 'password' => Hash::make('password'), 'is_active' => true, 'locale' => 'fr', 'email_verified_at' => now()],
            );
            if (! $user->hasAnyRole(['admin', 'cashier'])) {
                $user->assignRole($info['role']);
            }
            $ids[$legacyName] = $user->id;
        }

        return $ids;
    }

    private function legacyReference(Carbon $soldAt, int $bonId): string
    {
        return 'VTE-'.$soldAt->format('Ymd').'-'.str_pad((string) $bonId, 5, '0', STR_PAD_LEFT);
    }

    private function writeReport(): void
    {
        $lines = ['=== Rapport d\'import legacy '.now()->toDateTimeString().' ===', ...$this->log, ''];
        file_put_contents(storage_path('logs/legacy-import.log'), implode(PHP_EOL, $lines));
    }
}
