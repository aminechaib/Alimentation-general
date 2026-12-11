import { EmptyState } from '@/components/empty-state';
import { PageHeader } from '@/components/page-header';
import { Pagination, type Paginator } from '@/components/pagination';
import { StatCard } from '@/components/stat-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AppLayout from '@/layouts/app-layout';
import { formatCurrency, formatDateTime, formatQuantity } from '@/lib/format';
import { type BreadcrumbItem, type SharedData } from '@/types';
import { Head, router, usePage } from '@inertiajs/react';
import { ArrowLeftRight, Download, Warehouse } from 'lucide-react';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Stock', href: '/stock' }];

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

interface Movement {
    id: number;
    type: string;
    quantity: string;
    previous_quantity: string;
    new_quantity: string;
    reason: string | null;
    created_at: string;
    product?: { name: string; barcode: string | null; unit?: { symbol: string } | null } | null;
    user?: { name: string } | null;
}
interface Adjustment {
    id: number;
    type: string;
    quantity: string;
    reason: string | null;
    created_at: string;
    product?: { name: string } | null;
    user?: { name: string } | null;
}
interface Props {
    movements: Paginator<Movement>;
    adjustments: Adjustment[];
    filters: { product_id?: string; type?: string; from?: string; to?: string };
    types: string[];
    stats: { stock_value: number; sell_value: number; movements_today: number };
}

export default function StockIndex({ movements, adjustments, filters, types, stats }: Props) {
    const { settings } = usePage<SharedData>().props;
    const currency = settings?.currency ?? 'DZD';

    const apply = (patch: Record<string, string>) => {
        const params: Record<string, string> = { type: filters.type ?? '', from: filters.from ?? '', to: filters.to ?? '', ...patch };
        Object.keys(params).forEach((k) => params[k] === '' && delete params[k]);
        router.get('/stock', params, { preserveState: true, replace: true });
    };

    const exportUrl = `/stock/export?${new URLSearchParams(Object.entries({ from: filters.from ?? '', to: filters.to ?? '', type: filters.type ?? '' }).filter(([, v]) => v)).toString()}`;

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Stock" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader
                    title="Stock"
                    description="Mouvements et ajustements"
                    actions={
                        <Button variant="outline" asChild>
                            <a href={exportUrl}>
                                <Download /> Exporter
                            </a>
                        </Button>
                    }
                />

                <div className="grid gap-4 sm:grid-cols-3">
                    <StatCard title="Valeur d'achat" value={formatCurrency(stats.stock_value, currency)} icon={Warehouse} />
                    <StatCard title="Valeur de vente" value={formatCurrency(stats.sell_value, currency)} icon={Warehouse} tone="success" />
                    <StatCard title="Mouvements du jour" value={stats.movements_today} icon={ArrowLeftRight} />
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    <Card className="lg:col-span-2">
                        <CardHeader>
                            <CardTitle className="text-base">Mouvements</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            <div className="flex flex-wrap items-end gap-2">
                                <select
                                    value={filters.type ?? ''}
                                    onChange={(e) => apply({ type: e.target.value })}
                                    className="bg-background h-10 rounded-md border px-3 text-sm"
                                >
                                    <option value="">Tous types</option>
                                    {types.map((t) => (
                                        <option key={t} value={t}>
                                            {typeLabels[t] ?? t}
                                        </option>
                                    ))}
                                </select>
                                <Input type="date" value={filters.from ?? ''} onChange={(e) => apply({ from: e.target.value })} className="w-40" />
                                <Input type="date" value={filters.to ?? ''} onChange={(e) => apply({ to: e.target.value })} className="w-40" />
                            </div>

                            {movements.data.length === 0 ? (
                                <EmptyState icon={Warehouse} title="Aucun mouvement" />
                            ) : (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Date</TableHead>
                                            <TableHead>Produit</TableHead>
                                            <TableHead>Type</TableHead>
                                            <TableHead className="text-right">Qté</TableHead>
                                            <TableHead className="text-right">Après</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {movements.data.map((m) => (
                                            <TableRow key={m.id}>
                                                <TableCell className="text-sm">{formatDateTime(m.created_at)}</TableCell>
                                                <TableCell>
                                                    <span className="font-medium">{m.product?.name ?? '—'}</span>
                                                    <div className="text-muted-foreground text-xs">{m.product?.barcode}</div>
                                                </TableCell>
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
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            )}
                            <Pagination paginator={movements} />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Derniers ajustements</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {adjustments.length === 0 ? (
                                <p className="text-muted-foreground text-sm">Aucun ajustement.</p>
                            ) : (
                                <div className="space-y-2">
                                    {adjustments.map((a) => (
                                        <div key={a.id} className="rounded-lg border p-2 text-sm">
                                            <div className="flex justify-between">
                                                <span className="font-medium">{a.product?.name}</span>
                                                <span className={`tabular-nums ${Number(a.quantity) < 0 ? 'text-red-500' : 'text-emerald-500'}`}>
                                                    {formatQuantity(a.quantity)}
                                                </span>
                                            </div>
                                            <div className="text-muted-foreground flex justify-between text-xs">
                                                <span>{typeLabels[a.type] ?? a.type}</span>
                                                <span>{a.user?.name}</span>
                                            </div>
                                            {a.reason && <p className="text-muted-foreground text-xs">{a.reason}</p>}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </AppLayout>
    );
}
