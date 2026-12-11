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
import { formatCurrency, formatDate, formatDateTime } from '@/lib/format';
import { type SharedData } from '@/types';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { ArrowLeft, HandCoins, Receipt, Wallet } from 'lucide-react';
import { useState } from 'react';

interface Customer {
    id: number;
    name: string;
    phone: string | null;
    address: string | null;
    credit_limit: string;
    balance: string;
    notes: string | null;
    is_active: boolean;
}
interface Sale {
    id: number;
    reference: string;
    total: string;
    paid_amount: string;
    status: string;
    sold_at: string;
    items_count: number;
}
interface Payment {
    id: number;
    amount: string;
    method: string;
    paid_at: string;
    notes: string | null;
    user?: { name: string } | null;
}
interface Props {
    customer: Customer;
    sales: Paginator<Sale>;
    payments: Paginator<Payment>;
}

export default function CustomerShow({ customer, sales, payments }: Props) {
    const { settings } = usePage<SharedData>().props;
    const currency = settings?.currency ?? 'DZD';
    const { can } = useAuth();
    const [paying, setPaying] = useState(false);

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Clients', href: '/customers' },
                { title: customer.name, href: `/customers/${customer.id}` },
            ]}
        >
            <Head title={customer.name} />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader
                    title={customer.name}
                    description={[customer.phone, customer.address].filter(Boolean).join(' · ') || 'Fiche client'}
                    actions={
                        <>
                            <Button variant="outline" asChild>
                                <Link href="/customers">
                                    <ArrowLeft /> Retour
                                </Link>
                            </Button>
                            {can('customers.manage') && Number(customer.balance) > 0 && (
                                <Button onClick={() => setPaying(true)}>
                                    <HandCoins /> Encaisser
                                </Button>
                            )}
                        </>
                    }
                />

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    <StatCard
                        title="Solde dû"
                        value={formatCurrency(customer.balance, currency)}
                        tone={Number(customer.balance) > 0 ? 'warning' : 'success'}
                        icon={Wallet}
                    />
                    <StatCard title="Limite de crédit" value={formatCurrency(customer.credit_limit, currency)} icon={HandCoins} />
                    <StatCard title="Ventes" value={sales.total} icon={Receipt} />
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Ventes</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {sales.data.length === 0 ? (
                                <p className="text-muted-foreground text-sm">Aucune vente.</p>
                            ) : (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Référence</TableHead>
                                            <TableHead>Date</TableHead>
                                            <TableHead className="text-right">Total</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {sales.data.map((s) => (
                                            <TableRow key={s.id}>
                                                <TableCell>
                                                    <Link href={`/sales/${s.id}`} className="font-medium hover:underline">
                                                        {s.reference}
                                                    </Link>
                                                </TableCell>
                                                <TableCell className="text-sm">{formatDateTime(s.sold_at)}</TableCell>
                                                <TableCell className="text-right tabular-nums">{formatCurrency(s.total, currency)}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            )}
                            <div className="mt-3">
                                <Pagination paginator={sales} />
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Règlements</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {payments.data.length === 0 ? (
                                <p className="text-muted-foreground text-sm">Aucun règlement.</p>
                            ) : (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Date</TableHead>
                                            <TableHead>Mode</TableHead>
                                            <TableHead className="text-right">Montant</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {payments.data.map((p) => (
                                            <TableRow key={p.id}>
                                                <TableCell className="text-sm">{formatDate(p.paid_at)}</TableCell>
                                                <TableCell className="text-sm">{p.method}</TableCell>
                                                <TableCell className="text-right font-medium tabular-nums">
                                                    {formatCurrency(p.amount, currency)}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            )}
                            <div className="mt-3">
                                <Pagination paginator={payments} />
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>

            {paying && <PaymentDialog customer={customer} onClose={() => setPaying(false)} />}
        </AppLayout>
    );
}

function PaymentDialog({ customer, onClose }: { customer: Customer; onClose: () => void }) {
    const form = useForm({ amount: customer.balance, method: 'cash', notes: '' });
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(`/customers/${customer.id}/payments`, { preserveScroll: true, onSuccess: onClose });
    };
    return (
        <Dialog open onOpenChange={onClose}>
            <DialogContent className="max-w-sm">
                <DialogHeader>
                    <DialogTitle>Règlement client</DialogTitle>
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
                    <div>
                        <Label>Notes</Label>
                        <Input value={form.data.notes} onChange={(e) => form.setData('notes', e.target.value)} />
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
