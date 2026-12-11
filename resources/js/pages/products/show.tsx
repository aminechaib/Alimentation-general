import { PageHeader } from '@/components/page-header';
import { Pagination, type Paginator } from '@/components/pagination';
import { StatCard } from '@/components/stat-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AppLayout from '@/layouts/app-layout';
import { useAuth } from '@/lib/auth';
import { formatCurrency, formatDateTime, formatQuantity } from '@/lib/format';
import { type SharedData } from '@/types';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { ArrowLeft, Boxes, Euro, Percent } from 'lucide-react';
import { useState } from 'react';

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
    description: string | null;
    category?: { id: number; name: string } | null;
    unit?: { id: number; name: string; symbol: string } | null;
}

interface Movement {
    id: number;
    type: string;
    quantity: string;
    previous_quantity: string;
    new_quantity: string;
    reason: string | null;
    created_at: string;
    user?: { name: string } | null;
}

interface Props {
    product: Product;
    movements: Paginator<Movement>;
    soldLast30: string | number;
}

const typeLabels: Record<string, string> = {
    initial: 'Stock initial',
    purchase_receive: 'Réception achat',
    sale: 'Vente',
    customer_return: 'Retour client',
    supplier_return: 'Retour fournisseur',
    adjustment: 'Ajustement',
    damage: 'Avarié',
    expiry: 'Périmé',
    inventory: 'Inventaire',
};

export default function ProductShow({ product, movements, soldLast30 }: Props) {
    const { settings } = usePage<SharedData>().props;
    const currency = settings?.currency ?? 'DZD';
    const { can } = useAuth();
    const [adjusting, setAdjusting] = useState(false);

    const stock = Number(product.stock_quantity);
    const margin = Number(product.selling_price) - Number(product.purchase_price);
    const marginPercent = Number(product.purchase_price) > 0 ? (margin / Number(product.purchase_price)) * 100 : 0;

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Produits', href: '/products' },
                { title: product.name, href: `/products/${product.id}` },
            ]}
        >
            <Head title={product.name} />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader
                    title={product.name}
                    description={[product.barcode, product.sku, product.brand].filter(Boolean).join(' · ') || 'Détails du produit'}
                    actions={
                        <>
                            <Button variant="outline" asChild>
                                <Link href="/products">
                                    <ArrowLeft /> Retour
                                </Link>
                            </Button>
                            {can('stock.adjust') && (
                                <Button onClick={() => setAdjusting(true)}>
                                    <Boxes /> Ajuster le stock
                                </Button>
                            )}
                        </>
                    }
                />

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <StatCard
                        title="Stock actuel"
                        value={`${formatQuantity(stock)} ${product.unit?.symbol ?? ''}`}
                        hint={`Min: ${formatQuantity(product.min_stock)}`}
                        icon={Boxes}
                        tone={stock <= 0 ? 'danger' : stock <= Number(product.min_stock) ? 'warning' : 'success'}
                    />
                    <StatCard title="Prix d'achat" value={formatCurrency(product.purchase_price, currency)} icon={Euro} />
                    <StatCard title="Prix de vente" value={formatCurrency(product.selling_price, currency)} icon={Euro} />
                    <StatCard
                        title="Marge"
                        value={formatCurrency(margin, currency)}
                        hint={`${marginPercent.toFixed(1)} %`}
                        icon={Percent}
                        tone={margin >= 0 ? 'success' : 'danger'}
                    />
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Informations</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2 text-sm">
                            <Row label="Catégorie" value={product.category?.name ?? '—'} />
                            <Row label="Unité" value={product.unit ? `${product.unit.name} (${product.unit.symbol})` : '—'} />
                            <Row label="Marque" value={product.brand ?? '—'} />
                            <Row label="Prix de gros" value={product.wholesale_price ? formatCurrency(product.wholesale_price, currency) : '—'} />
                            <Row label="Expiration" value={product.expiration_date ? product.expiration_date.slice(0, 10) : '—'} />
                            <Row label="Statut" value={product.is_active ? 'Actif' : 'Inactif'} />
                            <Row label="Vendu (30 j)" value={formatQuantity(soldLast30)} />
                            {product.description && <p className="text-muted-foreground pt-2">{product.description}</p>}
                        </CardContent>
                    </Card>

                    <Card className="lg:col-span-2">
                        <CardHeader>
                            <CardTitle className="text-base">Mouvements de stock</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {movements.data.length === 0 ? (
                                <p className="text-muted-foreground text-sm">Aucun mouvement.</p>
                            ) : (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Date</TableHead>
                                            <TableHead>Type</TableHead>
                                            <TableHead className="text-right">Qté</TableHead>
                                            <TableHead className="text-right">Après</TableHead>
                                            <TableHead>Utilisateur</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {movements.data.map((m) => (
                                            <TableRow key={m.id}>
                                                <TableCell className="text-sm">{formatDateTime(m.created_at)}</TableCell>
                                                <TableCell className="text-sm">
                                                    {typeLabels[m.type] ?? m.type}
                                                    {m.reason && <div className="text-muted-foreground text-xs">{m.reason}</div>}
                                                </TableCell>
                                                <TableCell
                                                    className={`text-right tabular-nums ${Number(m.quantity) < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}
                                                >
                                                    {Number(m.quantity) > 0 ? '+' : ''}
                                                    {formatQuantity(m.quantity)}
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">{formatQuantity(m.new_quantity)}</TableCell>
                                                <TableCell className="text-sm">{m.user?.name ?? '—'}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            )}
                            <div className="mt-3">
                                <Pagination paginator={movements} />
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>

            {adjusting && <AdjustStockDialog productId={product.id} name={product.name} onClose={() => setAdjusting(false)} />}
        </AppLayout>
    );
}

function Row({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex items-center justify-between border-b py-1 last:border-0">
            <span className="text-muted-foreground">{label}</span>
            <span className="font-medium">{value}</span>
        </div>
    );
}

function AdjustStockDialog({ productId, name, onClose }: { productId: number; name: string; onClose: () => void }) {
    const form = useForm({ product_id: productId, type: 'increase', quantity: '', reason: '' });
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(`/products/${productId}/adjust-stock`, { preserveScroll: true, onSuccess: onClose });
    };
    return (
        <Dialog open onOpenChange={onClose}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>Ajuster le stock — {name}</DialogTitle>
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
