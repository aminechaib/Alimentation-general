import { EmptyState } from '@/components/empty-state';
import { PageHeader } from '@/components/page-header';
import { Pagination, type Paginator } from '@/components/pagination';
import { StatCard } from '@/components/stat-card';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AppLayout from '@/layouts/app-layout';
import { useAuth } from '@/lib/auth';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { type BreadcrumbItem, type SharedData } from '@/types';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { Lock, Unlock, Wallet } from 'lucide-react';
import { useState } from 'react';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Caisse', href: '/cash' }];

interface Session {
    id: number;
    status: string;
    opening_balance: string;
    expected_cash: string;
    counted_cash: string | null;
    difference: string | null;
    opened_at: string;
    closed_at: string | null;
    register?: { name: string } | null;
    user?: { name: string } | null;
}
interface Props {
    registers: { id: number; name: string; sessions: { id: number; user?: { name: string } | null }[] }[];
    sessions: Paginator<Session>;
    myOpenSession: Session | null;
}

export default function CashIndex({ registers, sessions, myOpenSession }: Props) {
    const { settings } = usePage<SharedData>().props;
    const currency = settings?.currency ?? 'DZD';
    const { can } = useAuth();
    const [opening, setOpening] = useState(false);

    const openSessions = registers.flatMap((r) => r.sessions.map((s) => ({ ...s, register: r })));

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Caisse" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader
                    title="Caisse"
                    description="Sessions, mouvements et clôtures"
                    actions={
                        can('cash.open') &&
                        !myOpenSession && (
                            <Button onClick={() => setOpening(true)}>
                                <Unlock /> Ouvrir la caisse
                            </Button>
                        )
                    }
                />

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    <StatCard
                        title="Ma session"
                        value={myOpenSession ? 'Ouverte' : 'Aucune'}
                        hint={myOpenSession?.register?.name}
                        icon={Wallet}
                        tone={myOpenSession ? 'success' : 'default'}
                    />
                    <StatCard title="Caisses ouvertes" value={openSessions.length} icon={Unlock} />
                    <StatCard title="Sessions affichées" value={sessions.total} icon={Lock} />
                </div>

                <Card>
                    <CardContent className="space-y-3 p-4">
                        {sessions.data.length === 0 ? (
                            <EmptyState icon={Wallet} title="Aucune session" description="Ouvrez une caisse pour commencer." />
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Caisse</TableHead>
                                        <TableHead>Utilisateur</TableHead>
                                        <TableHead>Ouverture</TableHead>
                                        <TableHead className="text-right">Fond initial</TableHead>
                                        <TableHead className="text-right">Attendu</TableHead>
                                        <TableHead>Statut</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {sessions.data.map((s) => (
                                        <TableRow key={s.id}>
                                            <TableCell>
                                                <Link href={`/cash/${s.id}`} className="font-medium hover:underline">
                                                    {s.register?.name ?? '—'}
                                                </Link>
                                            </TableCell>
                                            <TableCell className="text-sm">{s.user?.name ?? '—'}</TableCell>
                                            <TableCell className="text-sm">{formatDateTime(s.opened_at)}</TableCell>
                                            <TableCell className="text-right tabular-nums">{formatCurrency(s.opening_balance, currency)}</TableCell>
                                            <TableCell className="text-right tabular-nums">{formatCurrency(s.expected_cash, currency)}</TableCell>
                                            <TableCell>
                                                <StatusBadge status={s.status} />
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                        <Pagination paginator={sessions} />
                    </CardContent>
                </Card>
            </div>

            {opening && <OpenDialog registers={registers} onClose={() => setOpening(false)} />}
        </AppLayout>
    );
}

function OpenDialog({ registers, onClose }: { registers: { id: number; name: string }[]; onClose: () => void }) {
    const form = useForm({ cash_register_id: registers[0]?.id ? String(registers[0].id) : '', opening_balance: '0' });
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post('/cash/open', { preserveScroll: true, onSuccess: onClose });
    };
    return (
        <Dialog open onOpenChange={onClose}>
            <DialogContent className="max-w-sm">
                <DialogHeader>
                    <DialogTitle>Ouvrir la caisse</DialogTitle>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-3">
                    <div>
                        <Label>Caisse</Label>
                        <select
                            value={form.data.cash_register_id}
                            onChange={(e) => form.setData('cash_register_id', e.target.value)}
                            className="bg-background h-10 w-full rounded-md border px-3 text-sm"
                        >
                            {registers.map((r) => (
                                <option key={r.id} value={r.id}>
                                    {r.name}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <Label>Fond de caisse initial</Label>
                        <Input
                            type="number"
                            step="0.01"
                            min="0"
                            value={form.data.opening_balance}
                            onChange={(e) => form.setData('opening_balance', e.target.value)}
                        />
                        {form.errors.opening_balance && <p className="text-xs text-red-500">{form.errors.opening_balance}</p>}
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>
                            Annuler
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            Ouvrir
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
