import { PageHeader } from '@/components/page-header';
import { StatCard } from '@/components/stat-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AppLayout from '@/layouts/app-layout';
import { formatCurrency, formatDateTime, formatQuantity, statusLabels } from '@/lib/format';
import { type SharedData } from '@/types';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { ArrowLeft, Ban, Printer, ReceiptText, RotateCcw } from 'lucide-react';
import { useState } from 'react';

interface SaleItem {
    id: number;
    product_name: string;
    barcode: string | null;
    unit_label: string | null;
    quantity: string;
    unit_price: string;
    discount: string;
    total: string;
    product?: { id: number; name: string } | null;
}
interface Payment {
    id: number;
    amount: string;
    method: string;
    paid_at?: string;
}
interface ReturnItem {
    id: number;
    quantity: string;
    total: string;
    product?: { name: string } | null;
}
interface SaleReturn {
    id: number;
    reference: string;
    total: string;
    items: ReturnItem[];
}
interface Sale {
    id: number;
    reference: string;
    status: string;
    sold_at: string;
    subtotal: string;
    discount: string;
    total: string;
    paid_amount: string;
    change_amount: string;
    payment_method: string;
    notes: string | null;
    user?: { name: string } | null;
    customer?: { id: number; name: string } | null;
    items: SaleItem[];
    payments: Payment[];
    returns: SaleReturn[];
}

export default function SaleShow({ sale, canCancel, canRefund }: { sale: Sale; canCancel: boolean; canRefund: boolean }) {
    const { settings } = usePage<SharedData>().props;
    const currency = settings?.currency ?? 'DZD';
    const [cancelling, setCancelling] = useState(false);
    const [returning, setReturning] = useState(false);

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Ventes', href: '/sales' },
                { title: sale.reference, href: `/sales/${sale.id}` },
            ]}
        >
            <Head title={sale.reference} />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader
                    title={sale.reference}
                    description={`${formatDateTime(sale.sold_at)} · ${sale.user?.name ?? ''}`}
                    actions={
                        <>
                            <Button variant="outline" asChild>
                                <Link href="/sales">
                                    <ArrowLeft /> Retour
                                </Link>
                            </Button>
                            <Button variant="outline" asChild>
                                <a href={`/sales/${sale.id}/receipt?print=1`} target="_blank" rel="noopener noreferrer">
                                    <Printer /> Ticket
                                </a>
                            </Button>
                            {canRefund && sale.status === 'completed' && (
                                <Button onClick={() => setReturning(true)}>
                                    <RotateCcw /> Retour
                                </Button>
                            )}
                            {canCancel && sale.status === 'completed' && (
                                <Button variant="destructive" onClick={() => setCancelling(true)}>
                                    <Ban /> Annuler
                                </Button>
                            )}
                        </>
                    }
                />

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <StatCard title="Total" value={formatCurrency(sale.total, currency)} icon={ReceiptText} />
                    <StatCard title="Payé" value={formatCurrency(sale.paid_amount, currency)} tone="success" />
                    <StatCard title="Rendu" value={formatCurrency(sale.change_amount, currency)} />
                    <StatCard title="Statut" value={statusLabels[sale.status] ?? sale.status} />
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
                                        <TableHead className="text-right">P.U.</TableHead>
                                        <TableHead className="text-right">Remise</TableHead>
                                        <TableHead className="text-right">Total</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {sale.items.map((item) => (
                                        <TableRow key={item.id}>
                                            <TableCell>
                                                <span className="font-medium">{item.product_name}</span>
                                                <div className="text-muted-foreground text-xs">{item.barcode}</div>
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums">
                                                {formatQuantity(item.quantity)} {item.unit_label ?? ''}
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums">{formatCurrency(item.unit_price, currency)}</TableCell>
                                            <TableCell className="text-right tabular-nums">{formatCurrency(item.discount, currency)}</TableCell>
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
                                    <span className="tabular-nums">{formatCurrency(sale.subtotal, currency)}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">Remise</span>
                                    <span className="tabular-nums">{formatCurrency(sale.discount, currency)}</span>
                                </div>
                                <div className="flex justify-between border-t pt-1 text-base font-semibold">
                                    <span>Total</span>
                                    <span className="text-primary tabular-nums">{formatCurrency(sale.total, currency)}</span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Détails</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2 text-sm">
                            <Row label="Client" value={sale.customer?.name ?? 'Anonyme'} />
                            <Row label="Caissier" value={sale.user?.name ?? '—'} />
                            <Row label="Paiement" value={sale.payment_method} />
                            <Row label="Statut" value={statusLabels[sale.status] ?? sale.status} />
                            {sale.notes && <p className="text-muted-foreground pt-2">{sale.notes}</p>}
                            {sale.payments.length > 0 && (
                                <div className="pt-2">
                                    <p className="mb-1 font-medium">Paiements</p>
                                    {sale.payments.map((p) => (
                                        <div key={p.id} className="flex justify-between text-xs">
                                            <span className="text-muted-foreground">{p.method}</span>
                                            <span className="tabular-nums">{formatCurrency(p.amount, currency)}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                            {sale.returns.length > 0 && (
                                <div className="pt-2">
                                    <p className="mb-1 font-medium">Retours</p>
                                    {sale.returns.map((r) => (
                                        <div key={r.id} className="flex justify-between text-xs">
                                            <span className="text-muted-foreground">{r.reference}</span>
                                            <span className="tabular-nums">{formatCurrency(r.total, currency)}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>

            {cancelling && <CancelDialog sale={sale} onClose={() => setCancelling(false)} />}
            {returning && <ReturnDialog sale={sale} onClose={() => setReturning(false)} />}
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

function CancelDialog({ sale, onClose }: { sale: Sale; onClose: () => void }) {
    const form = useForm({ reason: '' });
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(`/sales/${sale.id}/cancel`, { preserveScroll: true, onSuccess: onClose });
    };
    return (
        <Dialog open onOpenChange={onClose}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>Annuler la vente {sale.reference}</DialogTitle>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-3">
                    <p className="text-muted-foreground text-sm">Le stock sera restauré et la vente marquée comme annulée.</p>
                    <div>
                        <Label>Motif *</Label>
                        <Input value={form.data.reason} onChange={(e) => form.setData('reason', e.target.value)} required />
                        {form.errors.reason && <p className="text-xs text-red-500">{form.errors.reason}</p>}
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>
                            Retour
                        </Button>
                        <Button type="submit" variant="destructive" disabled={form.processing}>
                            Annuler la vente
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function ReturnDialog({ sale, onClose }: { sale: Sale; onClose: () => void }) {
    const [reason, setReason] = useState('');
    const [refundMethod, setRefundMethod] = useState('cash');
    const [quantities, setQuantities] = useState<Record<number, string>>({});
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const total = sale.items.reduce(
        (sum, item) => sum + (Number(quantities[item.id] || 0) > 0 ? Number(quantities[item.id]) * Number(item.unit_price) : 0),
        0,
    );

    const submit = () => {
        setError(null);
        const items = sale.items
            .filter((item) => Number(quantities[item.id] || 0) > 0)
            .map((item) => ({ sale_item_id: item.id, quantity: Number(quantities[item.id]), restock: true }));
        if (items.length === 0) return setError('Sélectionnez au moins un article à retourner.');
        setProcessing(true);
        router.post(
            '/returns',
            { sale_id: sale.id, reason, refund_method: refundMethod, items },
            {
                preserveScroll: true,
                onSuccess: onClose,
                onError: (errors) => setError(Object.values(errors).flat().join(' ')),
                onFinish: () => setProcessing(false),
            },
        );
    };

    return (
        <Dialog open onOpenChange={onClose}>
            <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Retour sur {sale.reference}</DialogTitle>
                </DialogHeader>
                <div className="space-y-3">
                    {error && <p className="rounded border border-red-300 bg-red-50 px-2 py-1 text-xs text-red-700">{error}</p>}
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Article</TableHead>
                                <TableHead className="text-right">Vendu</TableHead>
                                <TableHead className="w-24">Retour</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sale.items.map((item) => (
                                <TableRow key={item.id}>
                                    <TableCell className="font-medium">{item.product_name}</TableCell>
                                    <TableCell className="text-right tabular-nums">{formatQuantity(item.quantity)}</TableCell>
                                    <TableCell>
                                        <Input
                                            type="number"
                                            step="0.001"
                                            min="0"
                                            max={item.quantity}
                                            value={quantities[item.id] ?? ''}
                                            onChange={(e) => setQuantities((prev) => ({ ...prev, [item.id]: e.target.value }))}
                                            className="h-8"
                                        />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    <div>
                        <Label>Motif</Label>
                        <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Produit défectueux, erreur..." />
                    </div>
                    <div>
                        <Label>Remboursement</Label>
                        <select
                            value={refundMethod}
                            onChange={(e) => setRefundMethod(e.target.value)}
                            className="bg-background h-10 w-full rounded-md border px-3 text-sm"
                        >
                            <option value="cash">Espèces</option>
                            <option value="credit">Avoir / crédit client</option>
                            <option value="none">Aucun</option>
                        </select>
                    </div>
                    <div className="flex justify-between border-t pt-2 text-sm font-semibold">
                        <span>Montant retourné</span>
                        <span className="tabular-nums">{formatCurrency(total, 'DZD')}</span>
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>
                        Annuler
                    </Button>
                    <Button onClick={submit} disabled={processing}>
                        Valider le retour
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
