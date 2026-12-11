import { PageHeader } from '@/components/page-header';
import { StatCard } from '@/components/stat-card';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AppLayout from '@/layouts/app-layout';
import { formatCurrency, formatDate, formatDateTime, formatQuantity } from '@/lib/format';
import { type BreadcrumbItem, type SharedData } from '@/types';
import { Head, router, usePage } from '@inertiajs/react';
import { AlertTriangle, Download, Package, Receipt, TrendingUp, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Rapports', href: '/reports' }];

interface Props {
    filters: { from: string; to: string };
    canFinancial: boolean;
    summary: {
        revenue: number;
        cost: number | null;
        gross_profit: number | null;
        expenses: number | null;
        net_result: number | null;
        sales_count: number;
        average_basket: number;
        discounts: number | null;
        purchases: number | null;
    };
    salesByDay: { date: string; total: number; profit: number }[];
    salesByProduct: { name: string; qty: string; revenue: string; cost: string }[];
    salesByCategory: { name: string; qty: string; revenue: string }[];
    salesByCashier: { name: string; count: number; revenue: string; profit: string }[];
    expensesByCategory: { name: string; total: string; count: number }[];
    stockByCategory: { name: string; qty: string; value: string }[];
    expiring: { id: number; name: string; stock_quantity: string; expiration_date: string }[];
    slowMoving: { id: number; name: string; stock_quantity: string; selling_price: string }[];
    supplierBalances: { id: number; name: string; balance: string }[];
    cashSessions: {
        id: number;
        expected_cash: string;
        counted_cash: string | null;
        difference: string | null;
        closed_at: string;
        register?: { name: string } | null;
        user?: { name: string } | null;
    }[];
}

export default function ReportsIndex({
    filters,
    canFinancial,
    summary,
    salesByDay,
    salesByProduct,
    salesByCategory,
    salesByCashier,
    expensesByCategory,
    stockByCategory,
    expiring,
    slowMoving,
    supplierBalances,
    cashSessions,
}: Props) {
    const { settings } = usePage<SharedData>().props;
    const currency = settings?.currency ?? 'DZD';
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);
    const [exportType, setExportType] = useState('sales');

    const apply = () => router.get('/reports', { from, to }, { preserveState: true, replace: true });
    const chartData = salesByDay.map((d) => ({ ...d, label: d.date.slice(5) }));

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Rapports" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader
                    title="Rapports"
                    description="Analyse des ventes, dépenses et stocks"
                    actions={
                        <div className="flex items-center gap-2">
                            <select
                                value={exportType}
                                onChange={(e) => setExportType(e.target.value)}
                                className="bg-background h-10 rounded-md border px-3 text-sm"
                            >
                                <option value="sales">Ventes</option>
                                <option value="products">Produits</option>
                                <option value="expenses">Dépenses</option>
                                <option value="purchases">Achats</option>
                                <option value="stock">Stock</option>
                            </select>
                            <a
                                href={`/reports/export?from=${filters.from}&to=${filters.to}&type=${exportType}`}
                                className={buttonVariants({ variant: 'outline' })}
                            >
                                <Download /> Exporter
                            </a>
                        </div>
                    }
                />

                <Card>
                    <CardContent className="flex flex-wrap items-end gap-2 p-4">
                        <div>
                            <label className="text-muted-foreground mb-1 block text-xs">Du</label>
                            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
                        </div>
                        <div>
                            <label className="text-muted-foreground mb-1 block text-xs">Au</label>
                            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
                        </div>
                        <button onClick={apply} className={buttonVariants({ variant: 'default' })}>
                            Actualiser
                        </button>
                    </CardContent>
                </Card>

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <StatCard
                        title="Chiffre d'affaires"
                        value={formatCurrency(summary.revenue, currency)}
                        hint={`${summary.sales_count} ventes`}
                        icon={Receipt}
                        tone="success"
                    />
                    <StatCard title="Panier moyen" value={formatCurrency(summary.average_basket, currency)} icon={TrendingUp} />
                    {canFinancial ? (
                        <>
                            <StatCard
                                title="Marge brute"
                                value={formatCurrency(summary.gross_profit ?? 0, currency)}
                                icon={TrendingUp}
                                tone="success"
                            />
                            <StatCard
                                title="Résultat net"
                                value={formatCurrency(summary.net_result ?? 0, currency)}
                                hint="Marge − dépenses"
                                tone={(summary.net_result ?? 0) >= 0 ? 'success' : 'danger'}
                                icon={Wallet}
                            />
                        </>
                    ) : (
                        <>
                            <StatCard title="Ventes" value={summary.sales_count} icon={Receipt} />
                            <StatCard title="Remises" value={formatCurrency(summary.discounts ?? 0, currency)} icon={Wallet} />
                        </>
                    )}
                </div>

                {canFinancial && (
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <StatCard title="Coût des ventes" value={formatCurrency(summary.cost ?? 0, currency)} icon={Package} />
                        <StatCard title="Dépenses" value={formatCurrency(summary.expenses ?? 0, currency)} icon={Wallet} tone="warning" />
                        <StatCard title="Achats" value={formatCurrency(summary.purchases ?? 0, currency)} icon={Package} />
                        <StatCard title="Remises" value={formatCurrency(summary.discounts ?? 0, currency)} icon={Wallet} />
                    </div>
                )}

                <div className="grid gap-4 lg:grid-cols-2">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Chiffre d'affaires par jour</CardTitle>
                        </CardHeader>
                        <CardContent className="h-64">
                            {chartData.length === 0 ? (
                                <p className="text-muted-foreground pt-10 text-center text-sm">Aucune donnée.</p>
                            ) : (
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={chartData} margin={{ left: 4, right: 8, top: 8 }}>
                                        <defs>
                                            <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="var(--color-chart-1)" stopOpacity={0.35} />
                                                <stop offset="95%" stopColor="var(--color-chart-1)" stopOpacity={0} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
                                        <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                                        <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={48} />
                                        <Tooltip formatter={(v: unknown) => formatCurrency(Number(v ?? 0), currency)} />
                                        <Area type="monotone" dataKey="total" stroke="var(--color-chart-1)" fill="url(#revGrad)" strokeWidth={2} />
                                    </AreaChart>
                                </ResponsiveContainer>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Ventes par catégorie</CardTitle>
                        </CardHeader>
                        <CardContent className="h-64">
                            {salesByCategory.length === 0 ? (
                                <p className="text-muted-foreground pt-10 text-center text-sm">Aucune donnée.</p>
                            ) : (
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={salesByCategory} margin={{ left: 4, right: 8, top: 8 }}>
                                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
                                        <XAxis
                                            dataKey="name"
                                            tick={{ fontSize: 10 }}
                                            tickLine={false}
                                            axisLine={false}
                                            interval={0}
                                            angle={-20}
                                            textAnchor="end"
                                            height={50}
                                        />
                                        <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={48} />
                                        <Tooltip formatter={(v: unknown) => formatCurrency(Number(v ?? 0), currency)} />
                                        <Bar dataKey="revenue" fill="var(--color-chart-2)" radius={[4, 4, 0, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            )}
                        </CardContent>
                    </Card>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Top produits</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Produit</TableHead>
                                        <TableHead className="text-right">Qté</TableHead>
                                        <TableHead className="text-right">CA</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {salesByProduct.slice(0, 10).map((p) => (
                                        <TableRow key={p.name}>
                                            <TableCell className="font-medium">{p.name}</TableCell>
                                            <TableCell className="text-right tabular-nums">{formatQuantity(p.qty)}</TableCell>
                                            <TableCell className="text-right tabular-nums">{formatCurrency(p.revenue, currency)}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>

                    {canFinancial && (
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base">Ventes par caissier</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Caissier</TableHead>
                                            <TableHead className="text-right">Ventes</TableHead>
                                            <TableHead className="text-right">CA</TableHead>
                                            <TableHead className="text-right">Marge</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {salesByCashier.map((c) => (
                                            <TableRow key={c.name}>
                                                <TableCell className="font-medium">{c.name}</TableCell>
                                                <TableCell className="text-right tabular-nums">{c.count}</TableCell>
                                                <TableCell className="text-right tabular-nums">{formatCurrency(c.revenue, currency)}</TableCell>
                                                <TableCell className="text-right tabular-nums">{formatCurrency(c.profit, currency)}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    )}
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Stock par catégorie</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Catégorie</TableHead>
                                        <TableHead className="text-right">Qté</TableHead>
                                        <TableHead className="text-right">Valeur</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {stockByCategory.map((c) => (
                                        <TableRow key={c.name}>
                                            <TableCell className="font-medium">{c.name}</TableCell>
                                            <TableCell className="text-right tabular-nums">{formatQuantity(c.qty)}</TableCell>
                                            <TableCell className="text-right tabular-nums">{formatCurrency(c.value, currency)}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>

                    {canFinancial && (
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base">Dépenses par catégorie</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Catégorie</TableHead>
                                            <TableHead className="text-right">Nombre</TableHead>
                                            <TableHead className="text-right">Total</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {expensesByCategory.map((c) => (
                                            <TableRow key={c.name}>
                                                <TableCell className="font-medium">{c.name}</TableCell>
                                                <TableCell className="text-right tabular-nums">{c.count}</TableCell>
                                                <TableCell className="text-right tabular-nums">{formatCurrency(c.total, currency)}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    )}
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-base">
                                <AlertTriangle className="size-4 text-amber-500" /> Expire bientôt
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            {expiring.length === 0 ? (
                                <p className="text-muted-foreground text-sm">Aucun produit concerné.</p>
                            ) : (
                                <div className="space-y-1 text-sm">
                                    {expiring.slice(0, 10).map((p) => (
                                        <div key={p.id} className="flex justify-between">
                                            <span className="truncate">{p.name}</span>
                                            <span className="shrink-0 text-xs text-amber-600 dark:text-amber-400">
                                                {formatDate(p.expiration_date)}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Stock dormant</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {slowMoving.length === 0 ? (
                                <p className="text-muted-foreground text-sm">Aucun produit dormant.</p>
                            ) : (
                                <div className="space-y-1 text-sm">
                                    {slowMoving.slice(0, 10).map((p) => (
                                        <div key={p.id} className="flex justify-between">
                                            <span className="truncate">{p.name}</span>
                                            <span className="text-muted-foreground shrink-0 text-xs">{formatQuantity(p.stock_quantity)}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Soldes fournisseurs</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {supplierBalances.length === 0 ? (
                                <p className="text-muted-foreground text-sm">Aucun solde.</p>
                            ) : (
                                <div className="space-y-1 text-sm">
                                    {supplierBalances.slice(0, 10).map((s) => (
                                        <div key={s.id} className="flex justify-between">
                                            <span className="truncate">{s.name}</span>
                                            <span className="shrink-0 text-xs font-medium">{formatCurrency(s.balance, currency)}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>

                {canFinancial && cashSessions.length > 0 && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Clôtures de caisse</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Caisse</TableHead>
                                        <TableHead>Utilisateur</TableHead>
                                        <TableHead>Clôture</TableHead>
                                        <TableHead className="text-right">Attendu</TableHead>
                                        <TableHead className="text-right">Compté</TableHead>
                                        <TableHead className="text-right">Écart</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {cashSessions.map((s) => (
                                        <TableRow key={s.id}>
                                            <TableCell className="font-medium">{s.register?.name}</TableCell>
                                            <TableCell className="text-sm">{s.user?.name}</TableCell>
                                            <TableCell className="text-sm">{formatDateTime(s.closed_at)}</TableCell>
                                            <TableCell className="text-right tabular-nums">{formatCurrency(s.expected_cash, currency)}</TableCell>
                                            <TableCell className="text-right tabular-nums">{formatCurrency(s.counted_cash ?? 0, currency)}</TableCell>
                                            <TableCell
                                                className={`text-right tabular-nums ${Number(s.difference ?? 0) < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}
                                            >
                                                {formatCurrency(s.difference ?? 0, currency)}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                )}
            </div>
        </AppLayout>
    );
}
