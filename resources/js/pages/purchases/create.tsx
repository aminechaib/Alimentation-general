import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AppLayout from '@/layouts/app-layout';
import { formatCurrency, todayISO } from '@/lib/format';
import { type BreadcrumbItem, type SharedData } from '@/types';
import { Head, router, usePage } from '@inertiajs/react';
import { ArrowLeft, Plus, Search, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Achats', href: '/purchases' },
    { title: 'Nouvel achat', href: '/purchases/create' },
];

interface Supplier {
    id: number;
    name: string;
}
interface SearchProduct {
    id: number;
    name: string;
    barcode: string | null;
    purchase_price: string;
    selling_price: string;
    stock_quantity: string;
}
interface Line {
    product_id: number;
    name: string;
    quantity: string;
    unit_cost: string;
    selling_price: string;
    discount: string;
}

export default function PurchaseCreate({ suppliers }: { suppliers: Supplier[] }) {
    const { settings } = usePage<SharedData>().props;
    const currency = settings?.currency ?? 'DZD';

    const [supplierId, setSupplierId] = useState('');
    const [orderDate, setOrderDate] = useState(todayISO());
    const [status, setStatus] = useState('ordered');
    const [discount, setDiscount] = useState('');
    const [paidAmount, setPaidAmount] = useState('');
    const [paymentMethod, setPaymentMethod] = useState('cash');
    const [notes, setNotes] = useState('');
    const [lines, setLines] = useState<Line[]>([]);
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<SearchProduct[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [processing, setProcessing] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const search = (value: string) => {
        setQuery(value);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(async () => {
            if (!value.trim()) return setResults([]);
            const res = await fetch(`/purchases/products-search?q=${encodeURIComponent(value)}`, { headers: { Accept: 'application/json' } });
            const data = await res.json();
            setResults(data.products ?? []);
        }, 200);
    };

    const addProduct = (p: SearchProduct) => {
        setLines((prev) => {
            if (prev.some((l) => l.product_id === p.id)) return prev;
            return [
                ...prev,
                { product_id: p.id, name: p.name, quantity: '1', unit_cost: p.purchase_price, selling_price: p.selling_price, discount: '0' },
            ];
        });
        setResults([]);
        setQuery('');
    };

    const updateLine = (id: number, patch: Partial<Line>) => setLines((prev) => prev.map((l) => (l.product_id === id ? { ...l, ...patch } : l)));
    const removeLine = (id: number) => setLines((prev) => prev.filter((l) => l.product_id !== id));

    const subtotal = lines.reduce((sum, l) => sum + Number(l.quantity || 0) * Number(l.unit_cost || 0), 0);
    const total = Math.max(0, subtotal - Number(discount || 0));

    const submit = () => {
        setError(null);
        if (!supplierId) return setError('Sélectionnez un fournisseur.');
        if (lines.length === 0) return setError('Ajoutez au moins un produit.');
        setProcessing(true);
        router.post(
            '/purchases',
            {
                supplier_id: Number(supplierId),
                order_date: orderDate,
                status,
                discount: Number(discount || 0),
                paid_amount: Number(paidAmount || 0),
                payment_method: paymentMethod,
                notes,
                items: lines.map((l) => ({
                    product_id: l.product_id,
                    quantity: Number(l.quantity),
                    unit_cost: Number(l.unit_cost),
                    selling_price: l.selling_price === '' ? null : Number(l.selling_price),
                    discount: Number(l.discount || 0),
                })),
            },
            {
                preserveScroll: true,
                onError: (errors) => setError(Object.values(errors).flat().join(' ')),
                onFinish: () => setProcessing(false),
            },
        );
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Nouvel achat" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader
                    title="Nouvel achat"
                    description="Créez une commande fournisseur"
                    actions={
                        <Button variant="outline" onClick={() => router.visit('/purchases')}>
                            <ArrowLeft /> Annuler
                        </Button>
                    }
                />

                {error && (
                    <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                        {error}
                    </div>
                )}

                <div className="grid gap-4 lg:grid-cols-3">
                    <Card className="lg:col-span-2">
                        <CardHeader>
                            <CardTitle className="text-base">Produits</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            <div className="relative">
                                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                                <Input
                                    value={query}
                                    onChange={(e) => search(e.target.value)}
                                    placeholder="Rechercher un produit à ajouter..."
                                    className="pl-9"
                                />
                                {results.length > 0 && (
                                    <div className="bg-popover absolute z-10 mt-1 max-h-64 w-full overflow-y-auto rounded-md border shadow-lg">
                                        {results.map((p) => (
                                            <button
                                                key={p.id}
                                                type="button"
                                                onClick={() => addProduct(p)}
                                                className="hover:bg-muted flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm"
                                            >
                                                <span>
                                                    <span className="font-medium">{p.name}</span>
                                                    <span className="text-muted-foreground ml-2 text-xs">{p.barcode}</span>
                                                </span>
                                                <span className="text-right text-xs">
                                                    <div>Achat {formatCurrency(p.purchase_price, currency)}</div>
                                                    <div className="text-muted-foreground">Vente {formatCurrency(p.selling_price, currency)}</div>
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {lines.length === 0 ? (
                                <p className="text-muted-foreground py-6 text-center text-sm">Aucun produit sélectionné.</p>
                            ) : (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Produit</TableHead>
                                            <TableHead className="w-24">Qté</TableHead>
                                            <TableHead className="w-28">Coût unit.</TableHead>
                                            <TableHead className="w-28">Prix vente</TableHead>
                                            <TableHead className="w-24">Remise</TableHead>
                                            <TableHead className="text-right">Total</TableHead>
                                            <TableHead />
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {lines.map((l) => (
                                            <TableRow key={l.product_id}>
                                                <TableCell className="font-medium">{l.name}</TableCell>
                                                <TableCell>
                                                    <Input
                                                        type="number"
                                                        step="0.001"
                                                        min="0"
                                                        value={l.quantity}
                                                        onChange={(e) => updateLine(l.product_id, { quantity: e.target.value })}
                                                        className="h-9"
                                                    />
                                                </TableCell>
                                                <TableCell>
                                                    <Input
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        value={l.unit_cost}
                                                        onChange={(e) => updateLine(l.product_id, { unit_cost: e.target.value })}
                                                        className="h-9"
                                                    />
                                                </TableCell>
                                                <TableCell>
                                                    <Input
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        value={l.selling_price}
                                                        onChange={(e) => updateLine(l.product_id, { selling_price: e.target.value })}
                                                        className="h-9"
                                                    />
                                                </TableCell>
                                                <TableCell>
                                                    <Input
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        value={l.discount}
                                                        onChange={(e) => updateLine(l.product_id, { discount: e.target.value })}
                                                        className="h-9"
                                                    />
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    {formatCurrency(Number(l.quantity) * Number(l.unit_cost) - Number(l.discount || 0), currency)}
                                                </TableCell>
                                                <TableCell>
                                                    <Button variant="ghost" size="icon" onClick={() => removeLine(l.product_id)}>
                                                        <Trash2 className="size-4 text-red-500" />
                                                    </Button>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Détails</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            <div>
                                <Label>Fournisseur *</Label>
                                <select
                                    value={supplierId}
                                    onChange={(e) => setSupplierId(e.target.value)}
                                    className="bg-background h-10 w-full rounded-md border px-3 text-sm"
                                >
                                    <option value="">Sélectionner...</option>
                                    {suppliers.map((s) => (
                                        <option key={s.id} value={s.id}>
                                            {s.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <Label>Date de commande</Label>
                                <Input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
                            </div>
                            <div>
                                <Label>Statut</Label>
                                <select
                                    value={status}
                                    onChange={(e) => setStatus(e.target.value)}
                                    className="bg-background h-10 w-full rounded-md border px-3 text-sm"
                                >
                                    <option value="ordered">Commandé</option>
                                    <option value="draft">Brouillon</option>
                                </select>
                            </div>
                            <div>
                                <Label>Remise globale</Label>
                                <Input type="number" step="0.01" min="0" value={discount} onChange={(e) => setDiscount(e.target.value)} />
                            </div>
                            <div>
                                <Label>Montant payé</Label>
                                <Input type="number" step="0.01" min="0" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} />
                            </div>
                            <div>
                                <Label>Mode de paiement</Label>
                                <select
                                    value={paymentMethod}
                                    onChange={(e) => setPaymentMethod(e.target.value)}
                                    className="bg-background h-10 w-full rounded-md border px-3 text-sm"
                                >
                                    <option value="cash">Espèces</option>
                                    <option value="card">Carte</option>
                                    <option value="bank">Virement</option>
                                </select>
                            </div>
                            <div>
                                <Label>Notes</Label>
                                <textarea
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                    rows={2}
                                    className="bg-background w-full rounded-md border px-3 py-2 text-sm"
                                />
                            </div>
                            <div className="space-y-1 border-t pt-2 text-sm">
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">Sous-total</span>
                                    <span className="tabular-nums">{formatCurrency(subtotal, currency)}</span>
                                </div>
                                <div className="flex justify-between text-base font-semibold">
                                    <span>Total</span>
                                    <span className="text-primary tabular-nums">{formatCurrency(total, currency)}</span>
                                </div>
                            </div>
                            <Button className="w-full" onClick={submit} disabled={processing}>
                                <Plus /> {processing ? 'Enregistrement...' : "Enregistrer l'achat"}
                            </Button>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </AppLayout>
    );
}
