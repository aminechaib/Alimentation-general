import { EmptyState } from '@/components/empty-state';
import { PageHeader } from '@/components/page-header';
import { Pagination, type Paginator } from '@/components/pagination';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AppLayout from '@/layouts/app-layout';
import { useAuth } from '@/lib/auth';
import { formatCurrency, formatDate } from '@/lib/format';
import { type BreadcrumbItem, type SharedData } from '@/types';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { Plus, Search, Truck } from 'lucide-react';
import { useState } from 'react';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Achats', href: '/purchases' }];

interface Purchase {
    id: number;
    reference: string;
    status: string;
    order_date: string;
    total: string;
    paid_amount: string;
    due_amount: string;
    supplier?: { name: string } | null;
    user?: { name: string } | null;
}

interface Props {
    purchases: Paginator<Purchase>;
    suppliers: { id: number; name: string }[];
    filters: { status?: string; supplier_id?: string; from?: string; to?: string; search?: string };
}

export default function PurchasesIndex({ purchases, suppliers, filters }: Props) {
    const { settings } = usePage<SharedData>().props;
    const currency = settings?.currency ?? 'DZD';
    const { can } = useAuth();
    const [search, setSearch] = useState(filters.search ?? '');

    const apply = (patch: Record<string, string>) => {
        const params: Record<string, string> = {
            search,
            status: filters.status ?? '',
            supplier_id: filters.supplier_id ?? '',
            from: filters.from ?? '',
            to: filters.to ?? '',
            ...patch,
        };
        Object.keys(params).forEach((k) => params[k] === '' && delete params[k]);
        router.get('/purchases', params, { preserveState: true, replace: true });
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Achats" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader
                    title="Achats"
                    description="Commandes et réceptions fournisseurs"
                    actions={
                        can('purchases.create') && (
                            <Button asChild>
                                <Link href="/purchases/create">
                                    <Plus /> Nouvel achat
                                </Link>
                            </Button>
                        )
                    }
                />

                <Card>
                    <CardContent className="space-y-3 p-4">
                        <div className="flex flex-wrap items-end gap-2">
                            <div className="relative min-w-48 flex-1">
                                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                                <Input
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && apply({ search })}
                                    placeholder="Référence..."
                                    className="pl-9"
                                />
                            </div>
                            <select
                                value={filters.supplier_id ?? ''}
                                onChange={(e) => apply({ supplier_id: e.target.value })}
                                className="bg-background h-10 rounded-md border px-3 text-sm"
                            >
                                <option value="">Tous fournisseurs</option>
                                {suppliers.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.name}
                                    </option>
                                ))}
                            </select>
                            <select
                                value={filters.status ?? ''}
                                onChange={(e) => apply({ status: e.target.value })}
                                className="bg-background h-10 rounded-md border px-3 text-sm"
                            >
                                <option value="">Tout statut</option>
                                <option value="draft">Brouillon</option>
                                <option value="ordered">Commandé</option>
                                <option value="partially_received">Partiellement reçu</option>
                                <option value="received">Reçu</option>
                                <option value="cancelled">Annulé</option>
                            </select>
                            <Input type="date" value={filters.from ?? ''} onChange={(e) => apply({ from: e.target.value })} className="w-40" />
                            <Input type="date" value={filters.to ?? ''} onChange={(e) => apply({ to: e.target.value })} className="w-40" />
                            <Button variant="outline" onClick={() => apply({ search })}>
                                <Search /> Filtrer
                            </Button>
                        </div>

                        {purchases.data.length === 0 ? (
                            <EmptyState icon={Truck} title="Aucun achat" />
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Référence</TableHead>
                                        <TableHead>Fournisseur</TableHead>
                                        <TableHead>Date</TableHead>
                                        <TableHead>Statut</TableHead>
                                        <TableHead className="text-right">Total</TableHead>
                                        <TableHead className="text-right">Reste</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {purchases.data.map((p) => (
                                        <TableRow key={p.id}>
                                            <TableCell>
                                                <Link href={`/purchases/${p.id}`} className="font-medium hover:underline">
                                                    {p.reference}
                                                </Link>
                                                <div className="text-muted-foreground text-xs">{p.user?.name}</div>
                                            </TableCell>
                                            <TableCell className="text-sm">{p.supplier?.name ?? '—'}</TableCell>
                                            <TableCell className="text-sm">{formatDate(p.order_date)}</TableCell>
                                            <TableCell>
                                                <StatusBadge status={p.status} />
                                            </TableCell>
                                            <TableCell className="text-right font-medium tabular-nums">{formatCurrency(p.total, currency)}</TableCell>
                                            <TableCell
                                                className={`text-right tabular-nums ${Number(p.due_amount) > 0 ? 'text-amber-600 dark:text-amber-400' : ''}`}
                                            >
                                                {formatCurrency(p.due_amount, currency)}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                        <Pagination paginator={purchases} />
                    </CardContent>
                </Card>
            </div>
        </AppLayout>
    );
}
