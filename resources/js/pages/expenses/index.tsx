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
import { formatCurrency, formatDate, todayISO } from '@/lib/format';
import { type BreadcrumbItem, type SharedData } from '@/types';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Plus, Receipt, Wallet } from 'lucide-react';
import { useState } from 'react';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Dépenses', href: '/expenses' }];

interface Expense {
    id: number;
    description: string;
    amount: string;
    payment_method: string;
    expense_date: string;
    attachment_path: string | null;
    category?: { name: string } | null;
    user?: { name: string } | null;
}
interface Props {
    expenses: Paginator<Expense>;
    categories: { id: number; name: string }[];
    filters: { from?: string; to?: string; expense_category_id?: string };
    summary: { total: number; count: number; by_category: { expense_category_id: number; total: string; category?: { name: string } | null }[] };
    openSessions: { id: number; register?: { name: string } | null }[];
}

export default function ExpensesIndex({ expenses, categories, filters, summary, openSessions }: Props) {
    const { settings } = usePage<SharedData>().props;
    const currency = settings?.currency ?? 'DZD';
    const { can } = useAuth();
    const [showForm, setShowForm] = useState(false);

    const form = useForm<{
        expense_category_id: string;
        description: string;
        amount: string;
        payment_method: string;
        expense_date: string;
        cash_register_session_id: string;
        attachment: File | null;
        [key: string]: string | File | null;
    }>({
        expense_category_id: '',
        description: '',
        amount: '',
        payment_method: 'cash',
        expense_date: todayISO(),
        cash_register_session_id: '',
        attachment: null,
    });

    const apply = (patch: Record<string, string>) => {
        const params: Record<string, string> = {
            from: filters.from ?? '',
            to: filters.to ?? '',
            expense_category_id: filters.expense_category_id ?? '',
            ...patch,
        };
        Object.keys(params).forEach((k) => params[k] === '' && delete params[k]);
        router.get('/expenses', params, { preserveState: true, replace: true });
    };

    const openCreate = () => {
        form.reset();
        form.setData({
            expense_category_id: '',
            description: '',
            amount: '',
            payment_method: 'cash',
            expense_date: todayISO(),
            cash_register_session_id: '',
            attachment: null,
        });
        form.clearErrors();
        setShowForm(true);
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post('/expenses', { forceFormData: true, preserveScroll: true, onSuccess: () => setShowForm(false) });
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Dépenses" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader
                    title="Dépenses"
                    description="Charges et sorties de caisse"
                    actions={
                        can('expenses.create') && (
                            <Button onClick={openCreate}>
                                <Plus /> Nouvelle dépense
                            </Button>
                        )
                    }
                />

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    <StatCard title="Total période" value={formatCurrency(summary.total, currency)} icon={Wallet} tone="warning" />
                    <StatCard title="Nombre" value={summary.count} icon={Receipt} />
                    <StatCard title="Catégories" value={summary.by_category.length} icon={Receipt} />
                </div>

                <Card>
                    <CardContent className="space-y-3 p-4">
                        <div className="flex flex-wrap items-end gap-2">
                            <Input type="date" value={filters.from ?? ''} onChange={(e) => apply({ from: e.target.value })} className="w-40" />
                            <Input type="date" value={filters.to ?? ''} onChange={(e) => apply({ to: e.target.value })} className="w-40" />
                            <select
                                value={filters.expense_category_id ?? ''}
                                onChange={(e) => apply({ expense_category_id: e.target.value })}
                                className="bg-background h-10 rounded-md border px-3 text-sm"
                            >
                                <option value="">Toutes catégories</option>
                                {categories.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {summary.by_category.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                                {summary.by_category.map((c) => (
                                    <span key={c.expense_category_id} className="bg-muted rounded-full px-3 py-1 text-xs">
                                        {c.category?.name}: <span className="font-medium">{formatCurrency(c.total, currency)}</span>
                                    </span>
                                ))}
                            </div>
                        )}

                        {expenses.data.length === 0 ? (
                            <EmptyState icon={Wallet} title="Aucune dépense" />
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Date</TableHead>
                                        <TableHead>Description</TableHead>
                                        <TableHead>Catégorie</TableHead>
                                        <TableHead className="text-right">Montant</TableHead>
                                        <TableHead>Utilisateur</TableHead>
                                        <TableHead />
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {expenses.data.map((e) => (
                                        <TableRow key={e.id}>
                                            <TableCell className="text-sm">{formatDate(e.expense_date)}</TableCell>
                                            <TableCell className="font-medium">{e.description}</TableCell>
                                            <TableCell className="text-sm">{e.category?.name ?? '—'}</TableCell>
                                            <TableCell className="text-right font-medium tabular-nums">
                                                {formatCurrency(e.amount, currency)}
                                            </TableCell>
                                            <TableCell className="text-sm">{e.user?.name ?? '—'}</TableCell>
                                            <TableCell>
                                                {can('expenses.manage') && (
                                                    <ConfirmButton
                                                        variant="ghost"
                                                        size="sm"
                                                        className="text-red-600"
                                                        title="Supprimer la dépense ?"
                                                        onConfirm={() => router.delete(`/expenses/${e.id}`, { preserveScroll: true })}
                                                    >
                                                        Supprimer
                                                    </ConfirmButton>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                        <Pagination paginator={expenses} />
                    </CardContent>
                </Card>
            </div>

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Nouvelle dépense</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                            <Label>Description *</Label>
                            <Input value={form.data.description} onChange={(e) => form.setData('description', e.target.value)} required />
                        </div>
                        <div>
                            <Label>Catégorie *</Label>
                            <select
                                value={form.data.expense_category_id}
                                onChange={(e) => form.setData('expense_category_id', e.target.value)}
                                className="bg-background h-10 w-full rounded-md border px-3 text-sm"
                                required
                            >
                                <option value="">Sélectionner...</option>
                                {categories.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <Label>Montant *</Label>
                            <Input
                                type="number"
                                step="0.01"
                                min="0.01"
                                value={form.data.amount}
                                onChange={(e) => form.setData('amount', e.target.value)}
                                required
                            />
                        </div>
                        <div>
                            <Label>Date</Label>
                            <Input type="date" value={form.data.expense_date} onChange={(e) => form.setData('expense_date', e.target.value)} />
                        </div>
                        <div>
                            <Label>Mode de paiement</Label>
                            <select
                                value={form.data.payment_method}
                                onChange={(e) => form.setData('payment_method', e.target.value)}
                                className="bg-background h-10 w-full rounded-md border px-3 text-sm"
                            >
                                <option value="cash">Espèces</option>
                                <option value="card">Carte</option>
                                <option value="credit">Crédit</option>
                            </select>
                        </div>
                        <div className="sm:col-span-2">
                            <Label>Caisse (optionnel)</Label>
                            <select
                                value={form.data.cash_register_session_id}
                                onChange={(e) => form.setData('cash_register_session_id', e.target.value)}
                                className="bg-background h-10 w-full rounded-md border px-3 text-sm"
                            >
                                <option value="">Hors caisse</option>
                                {openSessions.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.register?.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="sm:col-span-2">
                            <Label>Justificatif</Label>
                            <Input
                                type="file"
                                accept=".jpg,.jpeg,.png,.pdf"
                                onChange={(e) => form.setData('attachment', e.target.files?.[0] ?? null)}
                            />
                        </div>
                        <DialogFooter className="sm:col-span-2">
                            <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
                                Annuler
                            </Button>
                            <Button type="submit" disabled={form.processing}>
                                Enregistrer
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}
