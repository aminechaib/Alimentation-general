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
import { formatCurrency } from '@/lib/format';
import { type BreadcrumbItem, type SharedData } from '@/types';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { HandCoins, Plus, Search, Users } from 'lucide-react';
import { useState } from 'react';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Clients', href: '/customers' }];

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
interface Props {
    customers: Paginator<Customer>;
    filters: { search?: string };
    stats: { total: number; debt: number; with_debt: number };
}

export default function CustomersIndex({ customers, filters, stats }: Props) {
    const { settings } = usePage<SharedData>().props;
    const currency = settings?.currency ?? 'DZD';
    const { can } = useAuth();
    const [search, setSearch] = useState(filters.search ?? '');
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState<Customer | null>(null);
    const form = useForm<{
        name: string;
        phone: string;
        address: string;
        credit_limit: string;
        notes: string;
        is_active: boolean;
        [key: string]: string | boolean;
    }>({ name: '', phone: '', address: '', credit_limit: '', notes: '', is_active: true });

    const searchNow = () => router.get('/customers', search ? { search } : {}, { preserveState: true, replace: true });

    const openCreate = () => {
        setEditing(null);
        form.setData({ name: '', phone: '', address: '', credit_limit: '', notes: '', is_active: true });
        form.clearErrors();
        setShowForm(true);
    };
    const openEdit = (c: Customer) => {
        setEditing(c);
        form.setData({
            name: c.name,
            phone: c.phone ?? '',
            address: c.address ?? '',
            credit_limit: c.credit_limit,
            notes: c.notes ?? '',
            is_active: c.is_active,
        });
        form.clearErrors();
        setShowForm(true);
    };
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editing) {
            form.put(`/customers/${editing.id}`, { preserveScroll: true, onSuccess: () => setShowForm(false) });
        } else {
            form.post('/customers', { preserveScroll: true, onSuccess: () => setShowForm(false) });
        }
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Clients" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader
                    title="Clients"
                    description="Clients et crédits"
                    actions={
                        can('customers.manage') && (
                            <Button onClick={openCreate}>
                                <Plus /> Nouveau client
                            </Button>
                        )
                    }
                />

                <div className="grid gap-4 sm:grid-cols-3">
                    <StatCard title="Clients" value={stats.total} icon={Users} />
                    <StatCard title="Créances" value={formatCurrency(stats.debt, currency)} tone="warning" icon={HandCoins} />
                    <StatCard title="Clients débiteurs" value={stats.with_debt} tone="warning" />
                </div>

                <Card>
                    <CardContent className="space-y-3 p-4">
                        <div className="flex gap-2">
                            <div className="relative flex-1">
                                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                                <Input
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && searchNow()}
                                    placeholder="Nom ou téléphone..."
                                    className="pl-9"
                                />
                            </div>
                            <Button variant="outline" onClick={searchNow}>
                                <Search /> Filtrer
                            </Button>
                        </div>

                        {customers.data.length === 0 ? (
                            <EmptyState icon={Users} title="Aucun client" />
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Nom</TableHead>
                                        <TableHead>Téléphone</TableHead>
                                        <TableHead className="text-right">Limite crédit</TableHead>
                                        <TableHead className="text-right">Solde dû</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {customers.data.map((c) => (
                                        <TableRow key={c.id}>
                                            <TableCell>
                                                <Link href={`/customers/${c.id}`} className="font-medium hover:underline">
                                                    {c.name}
                                                </Link>
                                                {!c.is_active && <span className="bg-muted ml-2 rounded px-1.5 py-0.5 text-[10px]">Inactif</span>}
                                            </TableCell>
                                            <TableCell className="text-sm">{c.phone ?? '—'}</TableCell>
                                            <TableCell className="text-right tabular-nums">{formatCurrency(c.credit_limit, currency)}</TableCell>
                                            <TableCell
                                                className={`text-right tabular-nums ${Number(c.balance) > 0 ? 'font-medium text-amber-600 dark:text-amber-400' : ''}`}
                                            >
                                                {formatCurrency(c.balance, currency)}
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex justify-end gap-1">
                                                    {can('customers.manage') && (
                                                        <Button variant="ghost" size="sm" onClick={() => openEdit(c)}>
                                                            Modifier
                                                        </Button>
                                                    )}
                                                    {can('customers.manage') && (
                                                        <ConfirmButton
                                                            variant="ghost"
                                                            size="sm"
                                                            className="text-red-600"
                                                            title="Supprimer le client ?"
                                                            description="S'il possède des ventes, il sera désactivé."
                                                            onConfirm={() => router.delete(`/customers/${c.id}`, { preserveScroll: true })}
                                                        >
                                                            Supprimer
                                                        </ConfirmButton>
                                                    )}
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                        <Pagination paginator={customers} />
                    </CardContent>
                </Card>
            </div>

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>{editing ? 'Modifier le client' : 'Nouveau client'}</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={submit} className="space-y-3">
                        <div>
                            <Label>Nom *</Label>
                            <Input value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} required />
                            {form.errors.name && <p className="text-xs text-red-500">{form.errors.name}</p>}
                        </div>
                        <div>
                            <Label>Téléphone</Label>
                            <Input value={form.data.phone} onChange={(e) => form.setData('phone', e.target.value)} />
                        </div>
                        <div>
                            <Label>Adresse</Label>
                            <Input value={form.data.address} onChange={(e) => form.setData('address', e.target.value)} />
                        </div>
                        <div>
                            <Label>Limite de crédit</Label>
                            <Input
                                type="number"
                                step="0.01"
                                min="0"
                                value={form.data.credit_limit}
                                onChange={(e) => form.setData('credit_limit', e.target.value)}
                            />
                        </div>
                        <div>
                            <Label>Notes</Label>
                            <textarea
                                value={form.data.notes}
                                onChange={(e) => form.setData('notes', e.target.value)}
                                rows={2}
                                className="bg-background w-full rounded-md border px-3 py-2 text-sm"
                            />
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={form.data.is_active} onChange={(e) => form.setData('is_active', e.target.checked)} />
                            Actif
                        </label>
                        <DialogFooter>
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
