import { ConfirmButton } from '@/components/confirm-button';
import { EmptyState } from '@/components/empty-state';
import { PageHeader } from '@/components/page-header';
import { Pagination, type Paginator } from '@/components/pagination';
import { StatCard } from '@/components/stat-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AppLayout from '@/layouts/app-layout';
import { useAuth } from '@/lib/auth';
import { formatCurrency, formatQuantity } from '@/lib/format';
import { type BreadcrumbItem, type SharedData } from '@/types';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { AlertTriangle, Download, Package, PackageX, Plus, Search, SlidersHorizontal, Upload, Warehouse } from 'lucide-react';
import { useRef, useState } from 'react';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Produits', href: '/products' }];

interface Category {
    id: number;
    name: string;
}
interface Unit {
    id: number;
    name: string;
    symbol: string;
}
interface Product {
    id: number;
    name: string;
    barcode: string | null;
    sku: string | null;
    brand: string | null;
    purchase_price: string;
    selling_price: string;
    wholesale_price: string | null;
    stock_quantity: string;
    min_stock: string;
    expiration_date: string | null;
    is_active: boolean;
    deleted_at?: string | null;
    category?: Category | null;
    unit?: Unit | null;
}
interface Props {
    products: Paginator<Product>;
    categories: Category[];
    units: Unit[];
    filters: { search?: string; category_id?: string; stock_state?: string; archived?: string };
    stats: { total: number; low: number; out: number; value: number };
}

const emptyProduct = {
    name: '',
    barcode: '',
    sku: '',
    category_id: '',
    unit_id: '',
    brand: '',
    purchase_price: '',
    selling_price: '',
    wholesale_price: '',
    stock_quantity: '',
    min_stock: '',
    max_stock: '',
    expiration_date: '',
    description: '',
    is_active: true,
};

export default function ProductsIndex({ products, categories, units, filters, stats }: Props) {
    const { settings } = usePage<SharedData>().props;
    const currency = settings?.currency ?? 'DZD';
    const { can } = useAuth();

    const [search, setSearch] = useState(filters.search ?? '');
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState<Product | null>(null);
    const [adjusting, setAdjusting] = useState<Product | null>(null);
    const [importing, setImporting] = useState(false);
    const fileRef = useRef<HTMLInputElement>(null);

    const form = useForm<typeof emptyProduct & { [key: string]: string | boolean }>({ ...emptyProduct });

    const applyFilters = (patch: Record<string, string>) => {
        const params: Record<string, string> = {
            search,
            category_id: filters.category_id ?? '',
            stock_state: filters.stock_state ?? '',
            archived: filters.archived ?? '',
            ...patch,
        };
        Object.keys(params).forEach((k) => params[k] === '' && delete params[k]);
        router.get('/products', params, { preserveState: true, replace: true });
    };

    const openCreate = () => {
        setEditing(null);
        form.setData({ ...emptyProduct });
        form.clearErrors();
        setShowForm(true);
    };

    const openEdit = (product: Product) => {
        setEditing(product);
        form.setData({
            name: product.name,
            barcode: product.barcode ?? '',
            sku: product.sku ?? '',
            category_id: product.category?.id ? String(product.category.id) : '',
            unit_id: product.unit?.id ? String(product.unit.id) : '',
            brand: product.brand ?? '',
            purchase_price: product.purchase_price,
            selling_price: product.selling_price,
            wholesale_price: product.wholesale_price ?? '',
            stock_quantity: '',
            min_stock: product.min_stock,
            max_stock: '',
            expiration_date: product.expiration_date ? product.expiration_date.slice(0, 10) : '',
            description: '',
            is_active: product.is_active,
        });
        form.clearErrors();
        setShowForm(true);
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editing) {
            form.put(`/products/${editing.id}`, { preserveScroll: true, onSuccess: () => setShowForm(false) });
        } else {
            form.post('/products', { preserveScroll: true, onSuccess: () => setShowForm(false) });
        }
    };

    const importFile = (file: File) => {
        const data = new FormData();
        data.append('file', file);
        router.post('/products/import', data, {
            forceFormData: true,
            preserveScroll: true,
            onFinish: () => setImporting(false),
        });
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Produits" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader
                    title="Produits"
                    description="Catalogue, prix et niveaux de stock"
                    actions={
                        <>
                            <Button variant="outline" asChild>
                                <a href="/products/export">
                                    <Download /> Exporter
                                </a>
                            </Button>
                            {can('products.create') && (
                                <>
                                    <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={importing}>
                                        <Upload /> {importing ? 'Import...' : 'Importer CSV'}
                                    </Button>
                                    <input
                                        ref={fileRef}
                                        type="file"
                                        accept=".csv,.txt"
                                        className="hidden"
                                        onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (file) {
                                                setImporting(true);
                                                importFile(file);
                                            }
                                            e.target.value = '';
                                        }}
                                    />
                                    <Button onClick={openCreate}>
                                        <Plus /> Nouveau produit
                                    </Button>
                                </>
                            )}
                        </>
                    }
                />

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <StatCard title="Produits" value={stats.total} icon={Package} />
                    <StatCard title="Stock bas" value={stats.low} icon={AlertTriangle} tone="warning" />
                    <StatCard title="Ruptures" value={stats.out} icon={PackageX} tone="danger" />
                    <StatCard title="Valeur du stock" value={formatCurrency(stats.value, currency)} icon={Warehouse} />
                </div>

                <Card>
                    <CardContent className="flex flex-col gap-3 p-4">
                        <div className="flex flex-wrap items-end gap-2">
                            <div className="relative min-w-56 flex-1">
                                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                                <Input
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && applyFilters({ search })}
                                    placeholder="Nom, code-barres, SKU, marque..."
                                    className="pl-9"
                                />
                            </div>
                            <select
                                value={filters.category_id ?? ''}
                                onChange={(e) => applyFilters({ category_id: e.target.value })}
                                className="bg-background h-10 rounded-md border px-3 text-sm"
                            >
                                <option value="">Toutes catégories</option>
                                {categories.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                            <select
                                value={filters.stock_state ?? ''}
                                onChange={(e) => applyFilters({ stock_state: e.target.value })}
                                className="bg-background h-10 rounded-md border px-3 text-sm"
                            >
                                <option value="">Tout stock</option>
                                <option value="in">En stock</option>
                                <option value="low">Stock bas</option>
                                <option value="out">Rupture</option>
                            </select>
                            <Button variant="outline" onClick={() => applyFilters({ search })}>
                                <Search /> Filtrer
                            </Button>
                            <Button
                                variant={filters.archived ? 'default' : 'outline'}
                                onClick={() => applyFilters({ archived: filters.archived ? '' : '1' })}
                            >
                                <SlidersHorizontal /> Archivés
                            </Button>
                        </div>

                        {products.data.length === 0 ? (
                            <EmptyState icon={Package} title="Aucun produit" description="Ajustez les filtres ou créez un produit." />
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Produit</TableHead>
                                        <TableHead>Catégorie</TableHead>
                                        <TableHead className="text-right">Stock</TableHead>
                                        <TableHead className="text-right">Achat</TableHead>
                                        <TableHead className="text-right">Vente</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {products.data.map((product) => {
                                        const qty = Number(product.stock_quantity);
                                        const min = Number(product.min_stock);
                                        const low = qty <= min && qty > 0;
                                        return (
                                            <TableRow key={product.id}>
                                                <TableCell>
                                                    <Link href={`/products/${product.id}`} className="font-medium hover:underline">
                                                        {product.name}
                                                    </Link>
                                                    <div className="text-muted-foreground text-xs">{product.barcode ?? product.sku ?? '—'}</div>
                                                </TableCell>
                                                <TableCell className="text-sm">{product.category?.name ?? '—'}</TableCell>
                                                <TableCell className="text-right">
                                                    <span
                                                        className={
                                                            qty <= 0
                                                                ? 'rounded bg-red-500/10 px-2 py-0.5 text-xs text-red-600 dark:text-red-400'
                                                                : low
                                                                  ? 'rounded bg-amber-500/10 px-2 py-0.5 text-xs text-amber-700 dark:text-amber-400'
                                                                  : 'text-sm'
                                                        }
                                                    >
                                                        {formatQuantity(qty)} {product.unit?.symbol ?? ''}
                                                    </span>
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    {formatCurrency(product.purchase_price, currency)}
                                                </TableCell>
                                                <TableCell className="text-right font-medium tabular-nums">
                                                    {formatCurrency(product.selling_price, currency)}
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex justify-end gap-1">
                                                        {can('stock.adjust') && !product.deleted_at && (
                                                            <Button variant="ghost" size="sm" onClick={() => setAdjusting(product)}>
                                                                Stock
                                                            </Button>
                                                        )}
                                                        {can('products.update') && (
                                                            <Button variant="ghost" size="sm" onClick={() => openEdit(product)}>
                                                                Modifier
                                                            </Button>
                                                        )}
                                                        {can('products.delete') && !product.deleted_at && (
                                                            <ConfirmButton
                                                                variant="ghost"
                                                                size="sm"
                                                                className="text-red-600"
                                                                title="Archiver le produit ?"
                                                                description="Le produit sera masqué mais son historique conservé."
                                                                confirmLabel="Archiver"
                                                                onConfirm={() => router.delete(`/products/${product.id}`, { preserveScroll: true })}
                                                            >
                                                                Archiver
                                                            </ConfirmButton>
                                                        )}
                                                        {product.deleted_at && can('products.update') && (
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                onClick={() =>
                                                                    router.post(`/products/${product.id}/restore`, {}, { preserveScroll: true })
                                                                }
                                                            >
                                                                Restaurer
                                                            </Button>
                                                        )}
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        )}

                        <Pagination paginator={products} />
                    </CardContent>
                </Card>
            </div>

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{editing ? 'Modifier le produit' : 'Nouveau produit'}</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                            <Label>Nom *</Label>
                            <Input value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} required />
                            {form.errors.name && <p className="text-xs text-red-500">{form.errors.name}</p>}
                        </div>
                        <div>
                            <Label>Code-barres</Label>
                            <Input value={form.data.barcode} onChange={(e) => form.setData('barcode', e.target.value)} />
                            {form.errors.barcode && <p className="text-xs text-red-500">{form.errors.barcode}</p>}
                        </div>
                        <div>
                            <Label>SKU</Label>
                            <Input value={form.data.sku} onChange={(e) => form.setData('sku', e.target.value)} />
                        </div>
                        <div>
                            <Label>Catégorie</Label>
                            <select
                                value={form.data.category_id}
                                onChange={(e) => form.setData('category_id', e.target.value)}
                                className="bg-background h-10 w-full rounded-md border px-3 text-sm"
                            >
                                <option value="">—</option>
                                {categories.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <Label>Unité</Label>
                            <select
                                value={form.data.unit_id}
                                onChange={(e) => form.setData('unit_id', e.target.value)}
                                className="bg-background h-10 w-full rounded-md border px-3 text-sm"
                            >
                                <option value="">—</option>
                                {units.map((u) => (
                                    <option key={u.id} value={u.id}>
                                        {u.name} ({u.symbol})
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <Label>Marque</Label>
                            <Input value={form.data.brand} onChange={(e) => form.setData('brand', e.target.value)} />
                        </div>
                        <div>
                            <Label>Date d'expiration</Label>
                            <Input type="date" value={form.data.expiration_date} onChange={(e) => form.setData('expiration_date', e.target.value)} />
                        </div>
                        <div>
                            <Label>Prix d'achat *</Label>
                            <Input
                                type="number"
                                step="0.01"
                                min="0"
                                value={form.data.purchase_price}
                                onChange={(e) => form.setData('purchase_price', e.target.value)}
                                required
                            />
                            {form.errors.purchase_price && <p className="text-xs text-red-500">{form.errors.purchase_price}</p>}
                        </div>
                        <div>
                            <Label>Prix de vente *</Label>
                            <Input
                                type="number"
                                step="0.01"
                                min="0"
                                value={form.data.selling_price}
                                onChange={(e) => form.setData('selling_price', e.target.value)}
                                required
                            />
                            {form.errors.selling_price && <p className="text-xs text-red-500">{form.errors.selling_price}</p>}
                        </div>
                        <div>
                            <Label>Prix de gros</Label>
                            <Input
                                type="number"
                                step="0.01"
                                min="0"
                                value={form.data.wholesale_price}
                                onChange={(e) => form.setData('wholesale_price', e.target.value)}
                            />
                        </div>
                        {!editing && (
                            <div>
                                <Label>Stock initial</Label>
                                <Input
                                    type="number"
                                    step="0.001"
                                    min="0"
                                    value={form.data.stock_quantity}
                                    onChange={(e) => form.setData('stock_quantity', e.target.value)}
                                />
                            </div>
                        )}
                        <div>
                            <Label>Stock minimum</Label>
                            <Input
                                type="number"
                                step="0.001"
                                min="0"
                                value={form.data.min_stock}
                                onChange={(e) => form.setData('min_stock', e.target.value)}
                            />
                        </div>
                        <div>
                            <Label>Stock maximum</Label>
                            <Input
                                type="number"
                                step="0.001"
                                min="0"
                                value={form.data.max_stock}
                                onChange={(e) => form.setData('max_stock', e.target.value)}
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <Label>Description</Label>
                            <textarea
                                value={form.data.description}
                                onChange={(e) => form.setData('description', e.target.value)}
                                rows={2}
                                className="bg-background w-full rounded-md border px-3 py-2 text-sm"
                            />
                        </div>
                        <label className="flex items-center gap-2 text-sm sm:col-span-2">
                            <input type="checkbox" checked={form.data.is_active} onChange={(e) => form.setData('is_active', e.target.checked)} />
                            Actif
                        </label>
                        <DialogFooter className="sm:col-span-2">
                            <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
                                Annuler
                            </Button>
                            <Button type="submit" disabled={form.processing}>
                                {editing ? 'Enregistrer' : 'Créer'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {adjusting && <AdjustStockDialog product={adjusting} onClose={() => setAdjusting(null)} />}
        </AppLayout>
    );
}

function AdjustStockDialog({ product, onClose }: { product: Product; onClose: () => void }) {
    const form = useForm({ product_id: product.id, type: 'increase', quantity: '', reason: '' });
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(`/products/${product.id}/adjust-stock`, { preserveScroll: true, onSuccess: onClose });
    };
    return (
        <Dialog open onOpenChange={onClose}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>Ajuster le stock — {product.name}</DialogTitle>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-3">
                    <div>
                        <Label>Type</Label>
                        <select
                            value={form.data.type}
                            onChange={(e) => form.setData('type', e.target.value)}
                            className="bg-background h-10 w-full rounded-md border px-3 text-sm"
                        >
                            <option value="increase">Entrée</option>
                            <option value="decrease">Sortie</option>
                            <option value="damage">Avarié</option>
                            <option value="expiry">Périmé</option>
                            <option value="count">Inventaire (quantité finale)</option>
                        </select>
                    </div>
                    <div>
                        <Label>Quantité</Label>
                        <Input
                            type="number"
                            step="0.001"
                            value={form.data.quantity}
                            onChange={(e) => form.setData('quantity', e.target.value)}
                            required
                        />
                        {form.errors.quantity && <p className="text-xs text-red-500">{form.errors.quantity}</p>}
                    </div>
                    <div>
                        <Label>Motif</Label>
                        <Input value={form.data.reason} onChange={(e) => form.setData('reason', e.target.value)} />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>
                            Annuler
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            Valider
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
