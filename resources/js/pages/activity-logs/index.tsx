import { EmptyState } from '@/components/empty-state';
import { PageHeader } from '@/components/page-header';
import { Pagination, type Paginator } from '@/components/pagination';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AppLayout from '@/layouts/app-layout';
import { formatDateTime } from '@/lib/format';
import { type BreadcrumbItem } from '@/types';
import { Head, router } from '@inertiajs/react';
import { History, Search } from 'lucide-react';
import { useState } from 'react';

const breadcrumbs: BreadcrumbItem[] = [{ title: "Journal d'activité", href: '/activity-logs' }];

interface Log {
    id: number;
    action: string;
    description: string | null;
    subject_type: string | null;
    subject_id: number | null;
    ip_address: string | null;
    created_at: string;
    properties: Record<string, unknown> | null;
    user?: { name: string } | null;
}

interface Props {
    logs: Paginator<Log>;
    filters: { action?: string; user_id?: string; from?: string; to?: string };
}

export default function ActivityLogsIndex({ logs, filters }: Props) {
    const [action, setAction] = useState(filters.action ?? '');

    const apply = (patch: Record<string, string>) => {
        const params: Record<string, string> = { action, from: filters.from ?? '', to: filters.to ?? '', ...patch };
        Object.keys(params).forEach((k) => params[k] === '' && delete params[k]);
        router.get('/activity-logs', params, { preserveState: true, replace: true });
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Journal d'activité" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader title="Journal d'activité" description="Traçabilité des actions" />

                <Card>
                    <CardContent className="space-y-3 p-4">
                        <div className="flex flex-wrap items-end gap-2">
                            <div className="relative min-w-48 flex-1">
                                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                                <Input
                                    value={action}
                                    onChange={(e) => setAction(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && apply({ action })}
                                    placeholder="Action (ex: sale.created)..."
                                    className="pl-9"
                                />
                            </div>
                            <Input type="date" value={filters.from ?? ''} onChange={(e) => apply({ from: e.target.value })} className="w-40" />
                            <Input type="date" value={filters.to ?? ''} onChange={(e) => apply({ to: e.target.value })} className="w-40" />
                            <Button variant="outline" onClick={() => apply({ action })}>
                                <Search /> Filtrer
                            </Button>
                        </div>

                        {logs.data.length === 0 ? (
                            <EmptyState icon={History} title="Aucune activité" />
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Date</TableHead>
                                        <TableHead>Utilisateur</TableHead>
                                        <TableHead>Action</TableHead>
                                        <TableHead>Détail</TableHead>
                                        <TableHead>IP</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {logs.data.map((log) => (
                                        <TableRow key={log.id}>
                                            <TableCell className="text-sm whitespace-nowrap">{formatDateTime(log.created_at)}</TableCell>
                                            <TableCell className="text-sm">{log.user?.name ?? 'Système'}</TableCell>
                                            <TableCell>
                                                <span className="bg-muted rounded px-2 py-0.5 font-mono text-xs">{log.action}</span>
                                            </TableCell>
                                            <TableCell className="text-sm">
                                                {log.description ?? '—'}
                                                {log.subject_type && (
                                                    <div className="text-muted-foreground text-xs">
                                                        {log.subject_type.split('\\').pop()} #{log.subject_id}
                                                    </div>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-muted-foreground text-xs">{log.ip_address ?? '—'}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                        <Pagination paginator={logs} />
                    </CardContent>
                </Card>
            </div>
        </AppLayout>
    );
}
