import { ConfirmButton } from '@/components/confirm-button';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AppLayout from '@/layouts/app-layout';
import { type BreadcrumbItem } from '@/types';
import { Head, router, useForm } from '@inertiajs/react';
import { Plus, Ruler } from 'lucide-react';
import { useState } from 'react';

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Paramètres', href: '/settings' },
    { title: 'Unités', href: '/settings/units' },
];

interface Unit {
    id: number;
    name: string;
    symbol: string;
    allows_fraction: boolean;
    products_count: number;
}

export default function UnitsIndex({ units }: { units: Unit[] }) {
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState<Unit | null>(null);
    const form = useForm<{ name: string; symbol: string; allows_fraction: boolean; [key: string]: string | boolean }>({
        name: '',
        symbol: '',
        allows_fraction: false,
    });

    const openCreate = () => {
        setEditing(null);
        form.setData({ name: '', symbol: '', allows_fraction: false });
        form.clearErrors();
        setShowForm(true);
    };
    const openEdit = (u: Unit) => {
        setEditing(u);
        form.setData({ name: u.name, symbol: u.symbol, allows_fraction: u.allows_fraction });
        form.clearErrors();
        setShowForm(true);
    };
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editing) {
            form.put(`/settings/units/${editing.id}`, { preserveScroll: true, onSuccess: () => setShowForm(false) });
        } else {
            form.post('/settings/units', { preserveScroll: true, onSuccess: () => setShowForm(false) });
        }
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Unités" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader
                    title="Unités de mesure"
                    description="Pièces, kilogrammes, litres..."
                    actions={
                        <Button onClick={openCreate}>
                            <Plus /> Nouvelle unité
                        </Button>
                    }
                />

                <Card>
                    <CardContent className="p-4">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Nom</TableHead>
                                    <TableHead>Symbole</TableHead>
                                    <TableHead>Fraction autorisée</TableHead>
                                    <TableHead className="text-right">Produits</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {units.map((u) => (
                                    <TableRow key={u.id}>
                                        <TableCell className="flex items-center gap-2 font-medium">
                                            <Ruler className="text-muted-foreground size-4" /> {u.name}
                                        </TableCell>
                                        <TableCell>{u.symbol}</TableCell>
                                        <TableCell className="text-sm">{u.allows_fraction ? 'Oui' : 'Non'}</TableCell>
                                        <TableCell className="text-right tabular-nums">{u.products_count}</TableCell>
                                        <TableCell>
                                            <div className="flex justify-end gap-1">
                                                <Button variant="ghost" size="sm" onClick={() => openEdit(u)}>
                                                    Modifier
                                                </Button>
                                                <ConfirmButton
                                                    variant="ghost"
                                                    size="sm"
                                                    className="text-red-600"
                                                    title="Supprimer l'unité ?"
                                                    onConfirm={() => router.delete(`/settings/units/${u.id}`, { preserveScroll: true })}
                                                >
                                                    Supprimer
                                                </ConfirmButton>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="max-w-sm">
                    <DialogHeader>
                        <DialogTitle>{editing ? "Modifier l'unité" : 'Nouvelle unité'}</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={submit} className="space-y-3">
                        <div>
                            <Label>Nom *</Label>
                            <Input value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} required />
                            {form.errors.name && <p className="text-xs text-red-500">{form.errors.name}</p>}
                        </div>
                        <div>
                            <Label>Symbole *</Label>
                            <Input value={form.data.symbol} onChange={(e) => form.setData('symbol', e.target.value)} required />
                            {form.errors.symbol && <p className="text-xs text-red-500">{form.errors.symbol}</p>}
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                            <input
                                type="checkbox"
                                checked={form.data.allows_fraction}
                                onChange={(e) => form.setData('allows_fraction', e.target.checked)}
                            />
                            Autorise les quantités fractionnaires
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
