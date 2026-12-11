import { EmptyState } from '@/components/empty-state';
import { PageHeader } from '@/components/page-header';
import { Pagination, type Paginator } from '@/components/pagination';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AppLayout from '@/layouts/app-layout';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { type BreadcrumbItem, type SharedData } from '@/types';
import { Head, Link, usePage } from '@inertiajs/react';
import { RotateCcw } from 'lucide-react';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Retours', href: '/returns' }];

interface SaleReturn {
    id: number;
    reference: string;
    type: string;
    reason: string | null;
    total: string;
    created_at: string;
    items_count: number;
    sale?: { reference: string } | null;
    user?: { name: string } | null;
}

export default function ReturnsIndex({ returns }: { returns: Paginator<SaleReturn> }) {
    const { settings } = usePage<SharedData>().props;
    const currency = settings?.currency ?? 'DZD';

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Retours" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader title="Retours" description="Retours clients et fournisseurs" />

                <Card>
                    <CardContent className="space-y-3 p-4">
                        {returns.data.length === 0 ? (
                            <EmptyState icon={RotateCcw} title="Aucun retour" description="Les retours sont créés depuis la fiche d'une vente." />
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Référence</TableHead>
                                        <TableHead>Vente</TableHead>
                                        <TableHead>Date</TableHead>
                                        <TableHead>Motif</TableHead>
                                        <TableHead className="text-right">Articles</TableHead>
                                        <TableHead className="text-right">Montant</TableHead>
                                        <TableHead>Utilisateur</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {returns.data.map((r) => (
                                        <TableRow key={r.id}>
                                            <TableCell className="font-medium">{r.reference}</TableCell>
                                            <TableCell className="text-sm">
                                                {r.sale ? (
                                                    <Link href={`/sales/${r.sale.reference}`} className="hover:underline">
                                                        {r.sale.reference}
                                                    </Link>
                                                ) : (
                                                    '—'
                                                )}
                                            </TableCell>
                                            <TableCell className="text-sm">{formatDateTime(r.created_at)}</TableCell>
                                            <TableCell className="text-sm">{r.reason ?? '—'}</TableCell>
                                            <TableCell className="text-right tabular-nums">{r.items_count}</TableCell>
                                            <TableCell className="text-right font-medium tabular-nums">{formatCurrency(r.total, currency)}</TableCell>
                                            <TableCell className="text-sm">{r.user?.name ?? '—'}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                        <Pagination paginator={returns} />
                    </CardContent>
                </Card>
            </div>
        </AppLayout>
    );
}
