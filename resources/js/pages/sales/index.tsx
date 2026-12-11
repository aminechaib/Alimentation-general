import { EmptyState } from '@/components/empty-state';
import { PageHeader } from '@/components/page-header';
import { Pagination, type Paginator } from '@/components/pagination';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AppLayout from '@/layouts/app-layout';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { type BreadcrumbItem, type SharedData } from '@/types';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { Download, ReceiptText, Search } from 'lucide-react';
import { useState } from 'react';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Ventes', href: '/sales' }];

interface Sale {
    id: number;
    reference: string;
    total: string;
    paid_amount: string;
    payment_method: string;
    status: string;
    sold_at: string;
    items_count: number;
    user?: { name: string } | null;
    customer?: { name: string } | null;
}

interface Props {
    sales: Paginator<Sale>;
    filters: { from?: string; to?: string; status?: string; search?: string };
    canViewAll: boolean;
}

export default function SalesIndex({ sales, filters, canViewAll }: Props) {
    const { settings } = usePage<SharedData>().props;
    const currency = settings?.currency ?? 'DZD';
    const [search, setSearch] = useState(filters.search ?? '');

    const apply = (patch: Record<string, string>) => {
        const params: Record<string, string> = { search, from: filters.from ?? '', to: filters.to ?? '', status: filters.status ?? '', ...patch };
        Object.keys(params).forEach((k) => params[k] === '' && delete params[k]);
        router.get('/sales', params, { preserveState: true, replace: true });
    };

    const exportUrl = `/sales/export?${new URLSearchParams(Object.entries({ from: filters.from ?? '', to: filters.to ?? '', status: filters.status ?? '' }).filter(([, v]) => v)).toString()}`;

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Ventes" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader
                    title="Ventes"
                    description="Historique des transactions"
                    actions={
                        <Button variant="outline" asChild>
                            <a href={exportUrl}>
                                <Download /> Exporter
                            </a>
                        </Button>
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
                            <Input type="date" value={filters.from ?? ''} onChange={(e) => apply({ from: e.target.value })} className="w-40" />
                            <Input type="date" value={filters.to ?? ''} onChange={(e) => apply({ to: e.target.value })} className="w-40" />
                            <select
                                value={filters.status ?? ''}
                                onChange={(e) => apply({ status: e.target.value })}
                                className="bg-background h-10 rounded-md border px-3 text-sm"
                            >
                                <option value="">Tout statut</option>
                                <option value="completed">Finalisée</option>
                                <option value="cancelled">Annulée</option>
                                <option value="refunded">Remboursée</option>
                            </select>
                            <Button variant="outline" onClick={() => apply({ search })}>
                                <Search /> Filtrer
                            </Button>
                        </div>

                        {sales.data.length === 0 ? (
                            <EmptyState icon={ReceiptText} title="Aucune vente" />
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Référence</TableHead>
                                        <TableHead>Date</TableHead>
                                        {canViewAll && <TableHead>Caissier</TableHead>}
                                        <TableHead>Client</TableHead>
                                        <TableHead className="text-right">Articles</TableHead>
                                        <TableHead className="text-right">Total</TableHead>
                                        <TableHead>Statut</TableHead>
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
                                            {canViewAll && <TableCell className="text-sm">{s.user?.name ?? '—'}</TableCell>}
                                            <TableCell className="text-sm">{s.customer?.name ?? 'Anonyme'}</TableCell>
                                            <TableCell className="text-right tabular-nums">{s.items_count}</TableCell>
                                            <TableCell className="text-right font-medium tabular-nums">{formatCurrency(s.total, currency)}</TableCell>
                                            <TableCell>
                                                <StatusBadge status={s.status} />
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                        <Pagination paginator={sales} />
                    </CardContent>
                </Card>
            </div>
        </AppLayout>
    );
}
