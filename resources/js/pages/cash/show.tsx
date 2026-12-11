import { PageHeader } from '@/components/page-header';
import { StatCard } from '@/components/stat-card';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AppLayout from '@/layouts/app-layout';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { type SharedData } from '@/types';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { ArrowDownCircle, ArrowLeft, ArrowUpCircle, Lock } from 'lucide-react';
import { useState } from 'react';

interface Movement {
    id: number;
    type: string;
    amount: string;
    description: string | null;
    created_at: string;
    user?: { name: string } | null;
}
interface Session {
    id: number;
    status: string;
    opening_balance: string;
    expected_cash: string;
    counted_cash: string | null;
    difference: string | null;
    opened_at: string;
    closed_at: string | null;
    closing_notes: string | null;
    register?: { name: string } | null;
    user?: { name: string } | null;
    movements: Movement[];
}
interface Props {
    session: Session;
    sales: { id: number; reference: string; total: string; sold_at: string; items_count: number }[];
    expenses: { id: number; description: string; amount: string }[];
    canManage: boolean;
}

const movementLabels: Record<string, string> = {
    sale: 'Vente',
    refund: 'Remboursement',
    deposit: 'Dépôt',
    withdrawal: 'Retrait',
    expense: 'Dépense',
    opening: "Fond d'ouverture",
};

export default function CashShow({ session, sales, expenses, canManage }: Props) {
    const { settings } = usePage<SharedData>().props;
    const currency = settings?.currency ?? 'DZD';
    const [movementOpen, setMovementOpen] = useState(false);
    const [closeOpen, setCloseOpen] = useState(false);

    const cashIn = session.movements.filter((m) => Number(m.amount) > 0).reduce((s, m) => s + Number(m.amount), 0);
    const cashOut = session.movements.filter((m) => Number(m.amount) < 0).reduce((s, m) => s + Math.abs(Number(m.amount)), 0);
    const salesTotal = sales.reduce((s, x) => s + Number(x.total), 0);

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Caisse', href: '/cash' },
                { title: session.register?.name ?? 'Session', href: `/cash/${session.id}` },
            ]}
        >
            <Head title={`Session ${session.id}`} />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader
                    title={`${session.register?.name ?? 'Caisse'} — ${session.user?.name ?? ''}`}
                    description={`Ouverte le ${formatDateTime(session.opened_at)}`}
                    actions={
                        <>
                            <Button variant="outline" asChild>
                                <Link href="/cash">
                                    <ArrowLeft /> Retour
                                </Link>
                            </Button>
                            {canManage && session.status === 'open' && (
                                <>
                                    <Button variant="outline" onClick={() => setMovementOpen(true)}>
                                        <ArrowUpCircle /> Mouvement
                                    </Button>
                                    <Button onClick={() => setCloseOpen(true)}>
                                        <Lock /> Clôturer
                                    </Button>
                                </>
                            )}
                        </>
                    }
                />

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <StatCard title="Fond initial" value={formatCurrency(session.opening_balance, currency)} />
                    <StatCard title="Entrées" value={formatCurrency(cashIn, currency)} tone="success" icon={ArrowUpCircle} />
                    <StatCard title="Sorties" value={formatCurrency(cashOut, currency)} tone="danger" icon={ArrowDownCircle} />
                    <StatCard title="Attendu en caisse" value={formatCurrency(session.expected_cash, currency)} tone="default" />
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    <Card className="lg:col-span-2">
                        <CardHeader className="flex-row items-center justify-between">
                            <CardTitle className="text-base">Mouvements</CardTitle>
                            <StatusBadge status={session.status} />
                        </CardHeader>
                        <CardContent>
                            {session.movements.length === 0 ? (
                                <p className="text-muted-foreground text-sm">Aucun mouvement.</p>
                            ) : (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Heure</TableHead>
                                            <TableHead>Type</TableHead>
                                            <TableHead>Description</TableHead>
                                            <TableHead className="text-right">Montant</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {session.movements.map((m) => (
                                            <TableRow key={m.id}>
                                                <TableCell className="text-sm">{formatDateTime(m.created_at)}</TableCell>
                                                <TableCell className="text-sm">{movementLabels[m.type] ?? m.type}</TableCell>
                                                <TableCell className="text-sm">
                                                    {m.description ?? '—'}
                                                    <div className="text-muted-foreground text-xs">{m.user?.name}</div>
                                                </TableCell>
                                                <TableCell
                                                    className={`text-right tabular-nums ${Number(m.amount) < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}
                                                >
                                                    {formatCurrency(m.amount, currency)}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            )}
                        </CardContent>
                    </Card>

                    <div className="space-y-4">
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base">Résumé</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-2 text-sm">
                                <Row label="Ventes" value={`${sales.length} · ${formatCurrency(salesTotal, currency)}`} />
                                <Row
                                    label="Dépenses"
                                    value={formatCurrency(
                                        expenses.reduce((s, e) => s + Number(e.amount), 0),
                                        currency,
                                    )}
                                />
                                <Row label="Attendu" value={formatCurrency(session.expected_cash, currency)} />
                                {session.counted_cash !== null && <Row label="Compté" value={formatCurrency(session.counted_cash, currency)} />}
                                {session.difference !== null && <Row label="Écart" value={formatCurrency(session.difference, currency)} />}
                                {session.closing_notes && <p className="text-muted-foreground pt-1 text-xs">{session.closing_notes}</p>}
                            </CardContent>
                        </Card>

                        {session.status === 'open' && sales.length > 0 && (
                            <Card>
                                <CardHeader>
                                    <CardTitle className="text-base">Ventes</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-1">
                                    {sales.slice(0, 8).map((s) => (
                                        <Link key={s.id} href={`/sales/${s.id}`} className="flex justify-between text-sm hover:underline">
                                            <span>{s.reference}</span>
                                            <span className="tabular-nums">{formatCurrency(s.total, currency)}</span>
                                        </Link>
                                    ))}
                                </CardContent>
                            </Card>
                        )}
                    </div>
                </div>
            </div>

            {movementOpen && <MovementDialog sessionId={session.id} onClose={() => setMovementOpen(false)} />}
            {closeOpen && <CloseDialog session={session} onClose={() => setCloseOpen(false)} />}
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

function MovementDialog({ sessionId, onClose }: { sessionId: number; onClose: () => void }) {
    const form = useForm({ type: 'deposit', amount: '', description: '' });
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(`/cash/${sessionId}/movement`, { preserveScroll: true, onSuccess: onClose });
    };
    return (
        <Dialog open onOpenChange={onClose}>
            <DialogContent className="max-w-sm">
                <DialogHeader>
                    <DialogTitle>Mouvement de caisse</DialogTitle>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-3">
                    <div>
                        <Label>Type</Label>
                        <select
                            value={form.data.type}
                            onChange={(e) => form.setData('type', e.target.value)}
                            className="bg-background h-10 w-full rounded-md border px-3 text-sm"
                        >
                            <option value="deposit">Dépôt</option>
                            <option value="withdrawal">Retrait</option>
                        </select>
                    </div>
                    <div>
                        <Label>Montant</Label>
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
                        <Label>Description</Label>
                        <Input value={form.data.description} onChange={(e) => form.setData('description', e.target.value)} />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>
                            Annuler
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            Enregistrer
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function CloseDialog({ session, onClose }: { session: Session; onClose: () => void }) {
    const form = useForm({ counted_cash: session.expected_cash, closing_notes: '' });
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(`/cash/${session.id}/close`, { preserveScroll: true, onSuccess: onClose });
    };
    return (
        <Dialog open onOpenChange={onClose}>
            <DialogContent className="max-w-sm">
                <DialogHeader>
                    <DialogTitle>Clôturer la caisse</DialogTitle>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-3">
                    <div>
                        <Label>Montant compté</Label>
                        <Input
                            type="number"
                            step="0.01"
                            min="0"
                            value={form.data.counted_cash}
                            onChange={(e) => form.setData('counted_cash', e.target.value)}
                            required
                        />
                        {form.errors.counted_cash && <p className="text-xs text-red-500">{form.errors.counted_cash}</p>}
                    </div>
                    <div>
                        <Label>Notes</Label>
                        <Input value={form.data.closing_notes} onChange={(e) => form.setData('closing_notes', e.target.value)} />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>
                            Annuler
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            Clôturer
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
