import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import AppLayout from '@/layouts/app-layout';
import { type BreadcrumbItem } from '@/types';
import { Head, router } from '@inertiajs/react';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Rôles', href: '/roles' }];

interface Permission {
    id: number;
    name: string;
}
interface Role {
    id: number;
    name: string;
    users_count: number;
    permissions: Permission[];
}

export default function RolesIndex({ roles, permissionGroups }: { roles: Role[]; permissionGroups: Record<string, Permission[]> }) {
    const [editing, setEditing] = useState<Role | null>(null);

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Rôles" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader title="Rôles & permissions" description="Contrôlez les accès de chaque profil" />

                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    {roles.map((role) => (
                        <Card key={role.id}>
                            <CardHeader className="flex-row items-start justify-between">
                                <div>
                                    <CardTitle className="flex items-center gap-2 text-base">
                                        <ShieldCheck className="text-primary size-4" /> {role.name}
                                    </CardTitle>
                                    <p className="text-muted-foreground text-xs">
                                        {role.users_count} utilisateur(s) · {role.permissions.length} permission(s)
                                    </p>
                                </div>
                            </CardHeader>
                            <CardContent className="space-y-2">
                                <div className="flex flex-wrap gap-1">
                                    {role.permissions.slice(0, 6).map((p) => (
                                        <span key={p.id} className="bg-muted rounded px-1.5 py-0.5 text-[10px]">
                                            {p.name}
                                        </span>
                                    ))}
                                    {role.permissions.length > 6 && (
                                        <span className="text-muted-foreground text-[10px]">+{role.permissions.length - 6}</span>
                                    )}
                                </div>
                                <Button variant="outline" size="sm" onClick={() => setEditing(role)} className="w-full">
                                    Modifier les permissions
                                </Button>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            </div>

            {editing && <RoleDialog role={editing} permissionGroups={permissionGroups} onClose={() => setEditing(null)} />}
        </AppLayout>
    );
}

function RoleDialog({ role, permissionGroups, onClose }: { role: Role; permissionGroups: Record<string, Permission[]>; onClose: () => void }) {
    const [selected, setSelected] = useState<string[]>(role.permissions.map((p) => p.name));
    const [processing, setProcessing] = useState(false);

    const toggle = (name: string) => setSelected((prev) => (prev.includes(name) ? prev.filter((p) => p !== name) : [...prev, name]));
    const toggleGroup = (perms: Permission[], on: boolean) => {
        const names = perms.map((p) => p.name);
        setSelected((prev) => (on ? Array.from(new Set([...prev, ...names])) : prev.filter((p) => !names.includes(p))));
    };

    const submit = () => {
        setProcessing(true);
        router.put(
            `/roles/${role.id}`,
            { permissions: selected },
            { preserveScroll: true, onSuccess: onClose, onFinish: () => setProcessing(false) },
        );
    };

    return (
        <Dialog open onOpenChange={onClose}>
            <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Permissions — {role.name}</DialogTitle>
                </DialogHeader>
                <div className="space-y-3">
                    {Object.entries(permissionGroups).map(([group, perms]) => {
                        const allOn = perms.every((p) => selected.includes(p.name));
                        return (
                            <div key={group} className="rounded-lg border p-3">
                                <div className="mb-2 flex items-center justify-between">
                                    <span className="text-sm font-semibold capitalize">{group}</span>
                                    <button type="button" onClick={() => toggleGroup(perms, !allOn)} className="text-primary text-xs hover:underline">
                                        {allOn ? 'Tout retirer' : 'Tout sélectionner'}
                                    </button>
                                </div>
                                <div className="grid gap-1 sm:grid-cols-2">
                                    {perms.map((p) => (
                                        <label key={p.id} className="hover:bg-muted flex items-center gap-2 rounded px-1 py-0.5 text-sm">
                                            <input type="checkbox" checked={selected.includes(p.name)} onChange={() => toggle(p.name)} />
                                            {p.name}
                                        </label>
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>
                        Annuler
                    </Button>
                    <Button onClick={submit} disabled={processing}>
                        Enregistrer
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
