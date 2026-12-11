import { EmptyState } from '@/components/empty-state';
import { PageHeader } from '@/components/page-header';
import { StatCard } from '@/components/stat-card';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AppLayout from '@/layouts/app-layout';
import { formatCurrency, formatDateTime, formatQuantity } from '@/lib/format';
import { type BreadcrumbItem, type SharedData } from '@/types';
import { Head, Link, usePage } from '@inertiajs/react';
import { AlertTriangle, Banknote, PackageX, ReceiptText, TrendingUp, Wallet } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Tableau de bord', href: '/dashboard' }];

interface Props {
    canFinancial: boolean;
    stats: {
        today_sales: number;
        today_count: number;
        today_profit: number | null;
        stock_value: number | null;
        low_stock_count: number;
        out_of_stock_count: number;
        expenses_today: number | null;
        net_today: number | null;
    };
    bestSellers: { product_name: string; qty: string; revenue: string }[];
    recentSales: {
        id: number;
        reference: string;
        total: string;
        payment_method: string;
        sold_at: string;
        user?: { name: string };
        customer?: { name: string };
    }[];
    recentPurchases: { id: number; reference: string; total: string; status: string; order_date: string; supplier?: { name: string } }[];
    lowStock: { id: number; name: string; stock_quantity: string; min_stock: string; unit?: { symbol: string } }[];
    outOfStock: { id: number; name: string }[];
    dailySales: { date: string; label: string; total: number }[];
    monthlySales: { month: string; label: string; total: number }[];
    openSessions: { id: number; register?: { name: string }; user?: { name: string } }[];
}

export default function Dashboard({
    canFinancial,
    stats,
    bestSellers,
    recentSales,
    recentPurchases,
    lowStock,
    outOfStock,
    dailySales,
    monthlySales,
    openSessions,
}: Props) {
    const { settings } = usePage<SharedData>().props;
    const currency = settings?.currency ?? 'DZD';

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Tableau de bord" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader title="Tableau de bord" description="Vue d'ensemble de l'activité du magasin" />

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <StatCard
                        title="Ventes du jour"
                        value={formatCurrency(stats.today_sales, currency)}
                        hint={`${stats.today_count} transaction(s)`}
                        icon={Banknote}
                        tone="success"
                    />
                    {canFinancial ? (
                        <StatCard
                            title="Marge brute du jour"
                            value={formatCurrency(stats.today_profit ?? 0, currency)}
                            hint="Bénéfice avant dépenses"
                            icon={TrendingUp}
                            tone="success"
                        />
                    ) : (
                        <StatCard title="Transactions" value={stats.today_count} hint="Aujourd'hui" icon={ReceiptText} />
                    )}
                    <StatCard title="Produits en alerte" value={stats.low_stock_count} hint="Stock bas" icon={AlertTriangle} tone="warning" />
                    <StatCard title="Ruptures de stock" value={stats.out_of_stock_count} hint="Produits épuisés" icon={PackageX} tone="danger" />
                </div>

                {canFinancial && (
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <StatCard
                            title="Valeur du stock"
                            value={formatCurrency(stats.stock_value ?? 0, currency)}
                            hint="Au prix d'achat"
                            icon={PackageX}
                        />
                        <StatCard title="Dépenses du jour" value={formatCurrency(stats.expenses_today ?? 0, currency)} icon={Wallet} tone="warning" />
                        <StatCard
                            title="Résultat net du jour"
                            value={formatCurrency(stats.net_today ?? 0, currency)}
                            hint="Marge − dépenses"
                            icon={TrendingUp}
                            tone={(stats.net_today ?? 0) >= 0 ? 'success' : 'danger'}
                        />
                        <StatCard
                            title="Sessions de caisse"
                            value={openSessions.length}
                            hint="Caisses ouvertes"
                            icon={Wallet}
                            tone={openSessions.length > 0 ? 'success' : 'default'}
                        />
                    </div>
                )}

                <div className="grid gap-4 lg:grid-cols-2">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Ventes des 14 derniers jours</CardTitle>
                        </CardHeader>
                        <CardContent className="h-64">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={dailySales} margin={{ left: 4, right: 8, top: 8 }}>
                                    <defs>
                                        <linearGradient id="salesGradient" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="var(--color-chart-1)" stopOpacity={0.35} />
                                            <stop offset="95%" stopColor="var(--color-chart-1)" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
                                    <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                                    <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={48} />
                                    <Tooltip
                                        formatter={(value: unknown) => formatCurrency(Number(value ?? 0), currency)}
                                        labelStyle={{ color: 'inherit' }}
                                    />
                                    <Area type="monotone" dataKey="total" stroke="var(--color-chart-1)" fill="url(#salesGradient)" strokeWidth={2} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Ventes mensuelles (12 mois)</CardTitle>
                        </CardHeader>
                        <CardContent className="h-64">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={monthlySales} margin={{ left: 4, right: 8, top: 8 }}>
                                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
                                    <XAxis
                                        dataKey="label"
                                        tick={{ fontSize: 10 }}
                                        tickLine={false}
                                        axisLine={false}
                                        interval={0}
                                        angle={-25}
                                        textAnchor="end"
                                        height={50}
                                    />
                                    <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={48} />
                                    <Tooltip formatter={(value: unknown) => formatCurrency(Number(value ?? 0), currency)} />
                                    <Bar dataKey="total" fill="var(--color-chart-2)" radius={[4, 4, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </CardContent>
                    </Card>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                    <Card>
                        <CardHeader className="flex-row items-center justify-between">
                            <CardTitle className="text-base">Transactions récentes</CardTitle>
                            <Button variant="ghost" size="sm" asChild>
                                <Link href="/sales">Tout voir</Link>
                            </Button>
                        </CardHeader>
                        <CardContent className="p-0">
                            {recentSales.length === 0 ? (
                                <EmptyState title="Aucune vente" description="Les ventes apparaîtront ici." />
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
                                        {recentSales.map((sale) => (
                                            <TableRow key={sale.id}>
                                                <TableCell>
                                                    <Link href={`/sales/${sale.id}`} className="font-medium hover:underline">
                                                        {sale.reference}
                                                    </Link>
                                                    <div className="text-muted-foreground text-xs">{sale.user?.name}</div>
                                                </TableCell>
                                                <TableCell className="text-sm">{formatDateTime(sale.sold_at)}</TableCell>
                                                <TableCell className="text-right font-medium tabular-nums">
                                                    {formatCurrency(sale.total, currency)}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex-row items-center justify-between">
                            <CardTitle className="text-base">Meilleures ventes (30 jours)</CardTitle>
                            <Button variant="ghost" size="sm" asChild>
                                <Link href="/reports">Rapports</Link>
                            </Button>
                        </CardHeader>
                        <CardContent>
                            {bestSellers.length === 0 ? (
                                <EmptyState title="Pas encore de données" />
                            ) : (
                                <div className="space-y-3">
                                    {bestSellers.map((item, index) => (
                                        <div key={item.product_name} className="flex items-center justify-between gap-3">
                                            <div className="flex min-w-0 items-center gap-2">
                                                <span className="bg-primary/10 text-primary flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
                                                    {index + 1}
                                                </span>
                                                <span className="truncate text-sm">{item.product_name}</span>
                                            </div>
                                            <div className="flex shrink-0 items-center gap-3 text-sm">
                                                <span className="text-muted-foreground">{formatQuantity(item.qty)} u.</span>
                                                <span className="font-medium tabular-nums">{formatCurrency(item.revenue, currency)}</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    <Card className="lg:col-span-1">
                        <CardHeader>
                            <CardTitle className="text-base">Stock bas</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {lowStock.length === 0 ? (
                                <p className="text-muted-foreground text-sm">Aucun produit en alerte.</p>
                            ) : (
                                <div className="space-y-2">
                                    {lowStock.map((p) => (
                                        <div key={p.id} className="flex items-center justify-between gap-2 text-sm">
                                            <Link href={`/products/${p.id}`} className="truncate hover:underline">
                                                {p.name}
                                            </Link>
                                            <span className="shrink-0 rounded bg-amber-500/10 px-2 py-0.5 text-xs text-amber-700 dark:text-amber-400">
                                                {formatQuantity(p.stock_quantity)} / {formatQuantity(p.min_stock)} {p.unit?.symbol}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card className="lg:col-span-1">
                        <CardHeader>
                            <CardTitle className="text-base">Ruptures</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {outOfStock.length === 0 ? (
                                <p className="text-muted-foreground text-sm">Aucune rupture.</p>
                            ) : (
                                <div className="space-y-2">
                                    {outOfStock.map((p) => (
                                        <div key={p.id} className="flex items-center justify-between gap-2 text-sm">
                                            <Link href={`/products/${p.id}`} className="truncate hover:underline">
                                                {p.name}
                                            </Link>
                                            <span className="shrink-0 rounded bg-red-500/10 px-2 py-0.5 text-xs text-red-700 dark:text-red-400">
                                                0
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card className="lg:col-span-1">
                        <CardHeader className="flex-row items-center justify-between">
                            <CardTitle className="text-base">Achats récents</CardTitle>
                            <Button variant="ghost" size="sm" asChild>
                                <Link href="/purchases">Tout voir</Link>
                            </Button>
                        </CardHeader>
                        <CardContent>
                            {recentPurchases.length === 0 ? (
                                <p className="text-muted-foreground text-sm">Aucun achat.</p>
                            ) : (
                                <div className="space-y-2">
                                    {recentPurchases.map((p) => (
                                        <div key={p.id} className="flex items-center justify-between gap-2 text-sm">
                                            <Link href={`/purchases/${p.id}`} className="min-w-0">
                                                <span className="block truncate font-medium hover:underline">{p.supplier?.name}</span>
                                                <span className="text-muted-foreground text-xs">{p.reference}</span>
                                            </Link>
                                            <div className="flex shrink-0 flex-col items-end gap-1">
                                                <span className="tabular-nums">{formatCurrency(p.total, currency)}</span>
                                                <StatusBadge status={p.status} />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>

                {openSessions.length > 0 && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Caisses ouvertes</CardTitle>
                        </CardHeader>
                        <CardContent className="flex flex-wrap gap-2">
                            {openSessions.map((s) => (
                                <Link key={s.id} href={`/cash/${s.id}`} className="hover:bg-muted rounded-lg border px-3 py-2 text-sm">
                                    <span className="font-medium">{s.register?.name}</span> — {s.user?.name}
                                </Link>
                            ))}
                        </CardContent>
                    </Card>
                )}
            </div>
        </AppLayout>
    );
}
