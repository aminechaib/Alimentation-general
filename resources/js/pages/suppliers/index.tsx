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
import { Plus, Search, Truck } from 'lucide-react';
import { useState } from 'react';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Fournisseurs', href: '/suppliers' }];

interface Supplier {
    id: number;
    name: string;
    contact_person: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    notes: string | null;
    balance: string;
    is_active: boolean;
    purchases_count: number;
}

interface Props {
    suppliers: Paginator<Supplier>;
    filters: { search?: string };
    stats: { total: number; balance: number };
}

export default function SuppliersIndex({ suppliers, filters, stats }: Props) {
    const { settings } = usePage<SharedData>().props;
    const currency = settings?.currency ?? 'DZD';
    const { can } = useAuth();
    const [search, setSearch] = useState(filters.search ?? '');
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState<Supplier | null>(null);
    const form = useForm<{
        name: string;
        contact_person: string;
        phone: string;
        email: string;
        address: string;
        notes: string;
        is_active: boolean;
        [key: string]: string | boolean;
    }>({ name: '', contact_person: '', phone: '', email: '', address: '', notes: '', is_active: true });

    const searchNow = () => router.get('/suppliers', search ? { search } : {}, { preserveState: true, replace: true });

    const openCreate = () => {
        setEditing(null);
        form.setData({ name: '', contact_person: '', phone: '', email: '', address: '', notes: '', is_active: true });
        form.clearErrors();
        setShowForm(true);
    };
    const openEdit = (s: Supplier) => {
        setEditing(s);
        form.setData({
            name: s.name,
            contact_person: s.contact_person ?? '',
            phone: s.phone ?? '',
            email: s.email ?? '',
            address: s.address ?? '',
            notes: s.notes ?? '',
            is_active: s.is_active,
        });
        form.clearErrors();
        setShowForm(true);
    };
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editing) {
            form.put(`/suppliers/${editing.id}`, { preserveScroll: true, onSuccess: () => setShowForm(false) });
        } else {
            form.post('/suppliers', { preserveScroll: true, onSuccess: () => setShowForm(false) });
        }
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Fournisseurs" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader
                    title="Fournisseurs"
                    description="Gérez vos partenaires et soldes"
                    actions={
                        can('suppliers.manage') && (
                            <Button onClick={openCreate}>
                                <Plus /> Nouveau fournisseur
                            </Button>
                        )
                    }
                />

                <div className="grid gap-4 sm:grid-cols-2">
                    <StatCard title="Fournisseurs" value={stats.total} icon={Truck} />
                    <StatCard title="Solde à payer" value={formatCurrency(stats.balance, currency)} icon={Truck} tone="warning" />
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
                                    placeholder="Nom, téléphone, contact..."
                                    className="pl-9"
                                />
                            </div>
                            <Button variant="outline" onClick={searchNow}>
                                <Search /> Filtrer
                            </Button>
                        </div>

                        {suppliers.data.length === 0 ? (
                            <EmptyState icon={Truck} title="Aucun fournisseur" />
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Nom</TableHead>
                                        <TableHead>Contact</TableHead>
                                        <TableHead className="text-right">Achats</TableHead>
                                        <TableHead className="text-right">Solde</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {suppliers.data.map((s) => (
                                        <TableRow key={s.id}>
                                            <TableCell>
                                                <Link href={`/suppliers/${s.id}`} className="font-medium hover:underline">
                                                    {s.name}
                                                </Link>
                                                {!s.is_active && <span className="bg-muted ml-2 rounded px-1.5 py-0.5 text-[10px]">Inactif</span>}
                                            </TableCell>
                                            <TableCell className="text-sm">
                                                {s.contact_person ?? '—'}
                                                <div className="text-muted-foreground text-xs">{s.phone ?? s.email ?? ''}</div>
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums">{s.purchases_count}</TableCell>
                                            <TableCell
                                                className={`text-right tabular-nums ${Number(s.balance) > 0 ? 'text-amber-600 dark:text-amber-400' : ''}`}
                                            >
                                                {formatCurrency(s.balance, currency)}
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex justify-end gap-1">
                                                    {can('suppliers.manage') && (
                                                        <Button variant="ghost" size="sm" onClick={() => openEdit(s)}>
                                                            Modifier
                                                        </Button>
                                                    )}
                                                    {can('suppliers.manage') && (
                                                        <ConfirmButton
                                                            variant="ghost"
                                                            size="sm"
                                                            className="text-red-600"
                                                            title="Supprimer le fournisseur ?"
                                                            description="S'il possède des achats, il sera simplement désactivé."
                                                            onConfirm={() => router.delete(`/suppliers/${s.id}`, { preserveScroll: true })}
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
                        <Pagination paginator={suppliers} />
                    </CardContent>
                </Card>
            </div>

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>{editing ? 'Modifier le fournisseur' : 'Nouveau fournisseur'}</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                            <Label>Nom *</Label>
                            <Input value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} required />
                            {form.errors.name && <p className="text-xs text-red-500">{form.errors.name}</p>}
                        </div>
                        <div>
                            <Label>Personne de contact</Label>
                            <Input value={form.data.contact_person} onChange={(e) => form.setData('contact_person', e.target.value)} />
                        </div>
                        <div>
                            <Label>Téléphone</Label>
                            <Input value={form.data.phone} onChange={(e) => form.setData('phone', e.target.value)} />
                        </div>
                        <div>
                            <Label>Email</Label>
                            <Input type="email" value={form.data.email} onChange={(e) => form.setData('email', e.target.value)} />
                            {form.errors.email && <p className="text-xs text-red-500">{form.errors.email}</p>}
                        </div>
                        <div>
                            <Label>Adresse</Label>
                            <Input value={form.data.address} onChange={(e) => form.setData('address', e.target.value)} />
                        </div>
                        <div className="sm:col-span-2">
                            <Label>Notes</Label>
                            <textarea
                                value={form.data.notes}
                                onChange={(e) => form.setData('notes', e.target.value)}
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
                                Enregistrer
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}
