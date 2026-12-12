import { PageHeader } from '@/components/page-header';
import { StatCard } from '@/components/stat-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AppLayout from '@/layouts/app-layout';
import { useAuth } from '@/lib/auth';
import { formatCurrency, formatDate, formatDateTime, formatQuantity, statusLabels } from '@/lib/format';
import { type SharedData } from '@/types';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { ArrowLeft, CheckCircle2, PackageCheck, Wallet } from 'lucide-react';
import { useState } from 'react';

interface PurchaseItem {
    id: number;
    quantity: string;
    received_quantity: string;
    unit_cost: string;
    selling_price: string | null;
    discount: string;
    total: string;
    product?: { id: number; name: string; barcode: string | null } | null;
}
interface Purchase {
    id: number;
    reference: string;
    status: string;
    order_date: string;
    received_at: string | null;
    subtotal: string;
    discount: string;
    total: string;
    paid_amount: string;
    due_amount: string;
    notes: string | null;
    supplier?: { id: number; name: string } | null;
    user?: { name: string } | null;
    items: PurchaseItem[];
    payments: { id: number; amount: string; method: string; paid_at: string }[];
}

export default function PurchaseShow({ purchase, canReceive }: { purchase: Purchase; canReceive: boolean }) {
    const { settings } = usePage<SharedData>().props;
    const currency = settings?.currency ?? 'DZD';
    const { can } = useAuth();
    const [payOpen, setPayOpen] = useState(false);

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Achats', href: '/purchases' },
                { title: purchase.reference, href: `/purchases/${purchase.id}` },
            ]}
        >
            <Head title={purchase.reference} />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader
                    title={purchase.reference}
                    description={`${purchase.supplier?.name ?? ''} · ${formatDate(purchase.order_date)}`}
                    actions={
                        <>
                            <Button variant="outline" asChild>
                                <Link href="/purchases">
                                    <ArrowLeft /> Retour
                                </Link>
                            </Button>
                            {canReceive && can('purchases.receive') && (
                                <Button onClick={() => router.post(`/purchases/${purchase.id}/receive`, {}, { preserveScroll: true })}>
                                    <PackageCheck /> Réceptionner
                                </Button>
                            )}
                            {Number(purchase.due_amount) > 0 && can('purchases.manage') && (
                                <Button onClick={() => setPayOpen(true)}>
                                    <Wallet /> Payer
                                </Button>
                            )}
                        </>
                    }
                />

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <StatCard title="Total" value={formatCurrency(purchase.total, currency)} icon={CheckCircle2} />
                    <StatCard title="Payé" value={formatCurrency(purchase.paid_amount, currency)} tone="success" icon={CheckCircle2} />
                    <StatCard
                        title="Reste"
                        value={formatCurrency(purchase.due_amount, currency)}
                        tone={Number(purchase.due_amount) > 0 ? 'warning' : 'success'}
                        icon={Wallet}
                    />
                    <StatCard title="Statut" value={statusLabels[purchase.status] ?? purchase.status} />
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    <Card className="lg:col-span-2">
                        <CardHeader>
                            <CardTitle className="text-base">Articles</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Produit</TableHead>
                                        <TableHead className="text-right">Qté</TableHead>
                                        <TableHead className="text-right">Reçu</TableHead>
                                        <TableHead className="text-right">Coût</TableHead>
                                        <TableHead className="text-right">Prix vente</TableHead>
                                        <TableHead className="text-right">Total</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {purchase.items.map((item) => (
                                        <TableRow key={item.id}>
                                            <TableCell>
                                                {item.product ? (
                                                    <Link href={`/products/${item.product.id}`} className="font-medium hover:underline">
                                                        {item.product.name}
                                                    </Link>
                                                ) : (
                                                    '—'
                                                )}
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums">{formatQuantity(item.quantity)}</TableCell>
                                            <TableCell className="text-right tabular-nums">{formatQuantity(item.received_quantity)}</TableCell>
                                            <TableCell className="text-right tabular-nums">{formatCurrency(item.unit_cost, currency)}</TableCell>
                                            <TableCell className="text-right tabular-nums">
                                                {item.selling_price !== null ? formatCurrency(item.selling_price, currency) : '—'}
                                            </TableCell>
                                            <TableCell className="text-right font-medium tabular-nums">
                                                {formatCurrency(item.total, currency)}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>

                            <div className="mt-4 ml-auto max-w-xs space-y-1 text-sm">
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">Sous-total</span>
                                    <span className="tabular-nums">{formatCurrency(purchase.subtotal, currency)}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">Remise</span>
                                    <span className="tabular-nums">{formatCurrency(purchase.discount, currency)}</span>
                                </div>
                                <div className="flex justify-between border-t pt-1 text-base font-semibold">
                                    <span>Total</span>
                                    <span className="text-primary tabular-nums">{formatCurrency(purchase.total, currency)}</span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Informations</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2 text-sm">
                            <Row label="Fournisseur" value={purchase.supplier?.name ?? '—'} />
                            <Row label="Créé par" value={purchase.user?.name ?? '—'} />
                            <Row label="Date" value={formatDate(purchase.order_date)} />
                            <Row label="Réception" value={purchase.received_at ? formatDateTime(purchase.received_at) : '—'} />
                            {purchase.notes && <p className="text-muted-foreground pt-2">{purchase.notes}</p>}
                            {purchase.payments.length > 0 && (
                                <div className="pt-2">
                                    <p className="mb-1 font-medium">Paiements</p>
                                    {purchase.payments.map((p) => (
                                        <div key={p.id} className="flex justify-between text-xs">
                                            <span className="text-muted-foreground">
                                                {formatDate(p.paid_at)} · {p.method}
                                            </span>
                                            <span className="tabular-nums">{formatCurrency(p.amount, currency)}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>

            {payOpen && <PayDialog purchase={purchase} onClose={() => setPayOpen(false)} />}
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

function PayDialog({ purchase, onClose }: { purchase: Purchase; onClose: () => void }) {
    const form = useForm({ amount: purchase.due_amount, method: 'cash' });
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(`/purchases/${purchase.id}/pay`, { preserveScroll: true, onSuccess: onClose });
    };
    return (
        <Dialog open onOpenChange={onClose}>
            <DialogContent className="max-w-sm">
                <DialogHeader>
                    <DialogTitle>Payer l'achat</DialogTitle>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-3">
                    <div>
                        <Label>Montant</Label>
                        <Input
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={form.data.amount}
                            onChange={(e) => form.setData('amount', e.target.value)}
                            required
                        />
                        {form.errors.amount && <p className="text-xs text-red-500">{form.errors.amount}</p>}
                    </div>
                    <div>
                        <Label>Mode</Label>
                        <select
                            value={form.data.method}
                            onChange={(e) => form.setData('method', e.target.value)}
                            className="bg-background h-10 w-full rounded-md border px-3 text-sm"
                        >
                            <option value="cash">Espèces</option>
                            <option value="card">Carte</option>
                            <option value="bank">Virement</option>
                        </select>
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>
                            Annuler
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            Enregistrer
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
