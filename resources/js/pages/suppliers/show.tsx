import { PageHeader } from '@/components/page-header';
import { Pagination, type Paginator } from '@/components/pagination';
import { StatCard } from '@/components/stat-card';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AppLayout from '@/layouts/app-layout';
import { formatCurrency, formatDate } from '@/lib/format';
import { type SharedData } from '@/types';
import { Head, Link, usePage } from '@inertiajs/react';
import { ArrowLeft, Receipt } from 'lucide-react';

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
}
interface Purchase {
    id: number;
    reference: string;
    status: string;
    order_date: string;
    total: string;
    paid_amount: string;
    due_amount: string;
}

export default function SupplierShow({ supplier, purchases }: { supplier: Supplier; purchases: Paginator<Purchase> }) {
    const { settings } = usePage<SharedData>().props;
    const currency = settings?.currency ?? 'DZD';

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Fournisseurs', href: '/suppliers' },
                { title: supplier.name, href: `/suppliers/${supplier.id}` },
            ]}
        >
            <Head title={supplier.name} />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader
                    title={supplier.name}
                    description={[supplier.contact_person, supplier.phone, supplier.email].filter(Boolean).join(' · ') || 'Fiche fournisseur'}
                    actions={
                        <Button variant="outline" asChild>
                            <Link href="/suppliers">
                                <ArrowLeft /> Retour
                            </Link>
                        </Button>
                    }
                />

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    <StatCard
                        title="Solde à payer"
                        value={formatCurrency(supplier.balance, currency)}
                        tone={Number(supplier.balance) > 0 ? 'warning' : 'success'}
                        icon={Receipt}
                    />
                    <StatCard title="Achats" value={purchases.total} icon={Receipt} />
                    <StatCard title="Statut" value={supplier.is_active ? 'Actif' : 'Inactif'} />
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Coordonnées</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2 text-sm">
                            <Row label="Contact" value={supplier.contact_person ?? '—'} />
                            <Row label="Téléphone" value={supplier.phone ?? '—'} />
                            <Row label="Email" value={supplier.email ?? '—'} />
                            <Row label="Adresse" value={supplier.address ?? '—'} />
                            {supplier.notes && <p className="text-muted-foreground pt-2">{supplier.notes}</p>}
                        </CardContent>
                    </Card>

                    <Card className="lg:col-span-2">
                        <CardHeader>
                            <CardTitle className="text-base">Historique des achats</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {purchases.data.length === 0 ? (
                                <p className="text-muted-foreground text-sm">Aucun achat.</p>
                            ) : (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Référence</TableHead>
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
                                                </TableCell>
                                                <TableCell className="text-sm">{formatDate(p.order_date)}</TableCell>
                                                <TableCell>
                                                    <StatusBadge status={p.status} />
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">{formatCurrency(p.total, currency)}</TableCell>
                                                <TableCell className="text-right tabular-nums">{formatCurrency(p.due_amount, currency)}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            )}
                            <div className="mt-3">
                                <Pagination paginator={purchases} />
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </AppLayout>
    );
}

function Row({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex items-center justify-between border-b py-1 last:border-0">
            <span className="text-muted-foreground">{label}</span>
            <span className="font-medium">{value}</span>
        </div>
    );
}
