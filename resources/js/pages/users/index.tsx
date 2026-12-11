import { ConfirmButton } from '@/components/confirm-button';
import { EmptyState } from '@/components/empty-state';
import { PageHeader } from '@/components/page-header';
import { Pagination, type Paginator } from '@/components/pagination';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AppLayout from '@/layouts/app-layout';
import { formatDate } from '@/lib/format';
import { type BreadcrumbItem, type SharedData } from '@/types';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Plus, Search, UserCog } from 'lucide-react';
import { useState } from 'react';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Utilisateurs', href: '/users' }];

interface User {
    id: number;
    name: string;
    email: string;
    phone: string | null;
    is_active: boolean;
    created_at: string;
    roles: { id: number; name: string }[];
}
interface Props {
    users: Paginator<User>;
    roles: { id: number; name: string }[];
    filters: { search?: string };
}

export default function UsersIndex({ users, roles, filters }: Props) {
    const { auth } = usePage<SharedData>().props;
    const [search, setSearch] = useState(filters.search ?? '');
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState<User | null>(null);
    const form = useForm<{
        name: string;
        email: string;
        phone: string;
        password: string;
        roles: string[];
        is_active: boolean;
        [key: string]: string | boolean | string[];
    }>({ name: '', email: '', phone: '', password: '', roles: [], is_active: true });

    const searchNow = () => router.get('/users', search ? { search } : {}, { preserveState: true, replace: true });

    const openCreate = () => {
        setEditing(null);
        form.setData({ name: '', email: '', phone: '', password: '', roles: [], is_active: true });
        form.clearErrors();
        setShowForm(true);
    };
    const openEdit = (u: User) => {
        setEditing(u);
        form.setData({ name: u.name, email: u.email, phone: u.phone ?? '', password: '', roles: u.roles.map((r) => r.name), is_active: u.is_active });
        form.clearErrors();
        setShowForm(true);
    };
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editing) {
            form.put(`/users/${editing.id}`, { preserveScroll: true, onSuccess: () => setShowForm(false) });
        } else {
            form.post('/users', { preserveScroll: true, onSuccess: () => setShowForm(false) });
        }
    };
    const toggleRole = (name: string) => {
        const current = form.data.roles as string[];
        form.setData('roles', current.includes(name) ? current.filter((r) => r !== name) : [...current, name]);
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Utilisateurs" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader
                    title="Utilisateurs"
                    description="Comptes et rôles"
                    actions={
                        <Button onClick={openCreate}>
                            <Plus /> Nouvel utilisateur
                        </Button>
                    }
                />

                <Card>
                    <CardContent className="space-y-3 p-4">
                        <div className="flex gap-2">
                            <div className="relative flex-1">
                                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                                <Input
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && searchNow()}
                                    placeholder="Nom ou email..."
                                    className="pl-9"
                                />
                            </div>
                            <Button variant="outline" onClick={searchNow}>
                                <Search /> Filtrer
                            </Button>
                        </div>

                        {users.data.length === 0 ? (
                            <EmptyState icon={UserCog} title="Aucun utilisateur" />
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Nom</TableHead>
                                        <TableHead>Email</TableHead>
                                        <TableHead>Rôles</TableHead>
                                        <TableHead>Statut</TableHead>
                                        <TableHead>Créé le</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {users.data.map((u) => (
                                        <TableRow key={u.id}>
                                            <TableCell className="font-medium">{u.name}</TableCell>
                                            <TableCell className="text-sm">{u.email}</TableCell>
                                            <TableCell>
                                                <div className="flex flex-wrap gap-1">
                                                    {u.roles.map((r) => (
                                                        <span key={r.id} className="bg-primary/10 text-primary rounded px-2 py-0.5 text-xs">
                                                            {r.name}
                                                        </span>
                                                    ))}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <span
                                                    className={`rounded px-2 py-0.5 text-xs ${u.is_active ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-red-500/10 text-red-700 dark:text-red-400'}`}
                                                >
                                                    {u.is_active ? 'Actif' : 'Inactif'}
                                                </span>
                                            </TableCell>
                                            <TableCell className="text-sm">{formatDate(u.created_at)}</TableCell>
                                            <TableCell>
                                                <div className="flex justify-end gap-1">
                                                    <Button variant="ghost" size="sm" onClick={() => openEdit(u)}>
                                                        Modifier
                                                    </Button>
                                                    {auth.user?.id !== u.id && (
                                                        <>
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                onClick={() => router.post(`/users/${u.id}/toggle`, {}, { preserveScroll: true })}
                                                            >
                                                                {u.is_active ? 'Désactiver' : 'Activer'}
                                                            </Button>
                                                            <ConfirmButton
                                                                variant="ghost"
                                                                size="sm"
                                                                className="text-red-600"
                                                                title="Supprimer l'utilisateur ?"
                                                                description="S'il possède des ventes, il sera désactivé."
                                                                onConfirm={() => router.delete(`/users/${u.id}`, { preserveScroll: true })}
                                                            >
                                                                Supprimer
                                                            </ConfirmButton>
                                                        </>
                                                    )}
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                        <Pagination paginator={users} />
                    </CardContent>
                </Card>
            </div>

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>{editing ? "Modifier l'utilisateur" : 'Nouvel utilisateur'}</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={submit} className="space-y-3">
                        <div>
                            <Label>Nom *</Label>
                            <Input value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} required />
                            {form.errors.name && <p className="text-xs text-red-500">{form.errors.name}</p>}
                        </div>
                        <div>
                            <Label>Email *</Label>
                            <Input type="email" value={form.data.email} onChange={(e) => form.setData('email', e.target.value)} required />
                            {form.errors.email && <p className="text-xs text-red-500">{form.errors.email}</p>}
                        </div>
                        <div>
                            <Label>Téléphone</Label>
                            <Input value={form.data.phone} onChange={(e) => form.setData('phone', e.target.value)} />
                        </div>
                        <div>
                            <Label>{editing ? 'Nouveau mot de passe (optionnel)' : 'Mot de passe *'}</Label>
                            <Input
                                type="password"
                                value={form.data.password}
                                onChange={(e) => form.setData('password', e.target.value)}
                                required={!editing}
                            />
                            {form.errors.password && <p className="text-xs text-red-500">{form.errors.password}</p>}
                        </div>
                        <div>
                            <Label>Rôles *</Label>
                            <div className="mt-1 grid grid-cols-2 gap-2">
                                {roles.map((r) => (
                                    <label key={r.id} className="flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm">
                                        <input
                                            type="checkbox"
                                            checked={(form.data.roles as string[]).includes(r.name)}
                                            onChange={() => toggleRole(r.name)}
                                        />
                                        {r.name}
                                    </label>
                                ))}
                            </div>
                            {form.errors.roles && <p className="text-xs text-red-500">{form.errors.roles}</p>}
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={form.data.is_active} onChange={(e) => form.setData('is_active', e.target.checked)} />
                            Actif
                        </label>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
                                Annuler
                            </Button>
                            <Button type="submit" disabled={form.processing}>
                                Enregistrer
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}
