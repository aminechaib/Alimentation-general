import { ConfirmButton } from '@/components/confirm-button';
import { EmptyState } from '@/components/empty-state';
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
import { FolderTree, Plus } from 'lucide-react';
import { useState } from 'react';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Catégories', href: '/categories' }];

interface Category {
    id: number;
    name: string;
    slug: string;
    description: string | null;
    is_active: boolean;
    products_count: number;
    parent?: { id: number; name: string } | null;
}

export default function CategoriesIndex({ categories, parents }: { categories: Category[]; parents: { id: number; name: string }[] }) {
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState<Category | null>(null);
    const form = useForm<{ name: string; slug: string; parent_id: string; description: string; is_active: boolean; [key: string]: string | boolean }>(
        { name: '', slug: '', parent_id: '', description: '', is_active: true },
    );

    const openCreate = () => {
        setEditing(null);
        form.setData({ name: '', slug: '', parent_id: '', description: '', is_active: true });
        form.clearErrors();
        setShowForm(true);
    };

    const openEdit = (category: Category) => {
        setEditing(category);
        form.setData({
            name: category.name,
            slug: category.slug,
            parent_id: category.parent?.id ? String(category.parent.id) : '',
            description: category.description ?? '',
            is_active: category.is_active,
        });
        form.clearErrors();
        setShowForm(true);
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editing) {
            form.put(`/categories/${editing.id}`, { preserveScroll: true, onSuccess: () => setShowForm(false) });
        } else {
            form.post('/categories', { preserveScroll: true, onSuccess: () => setShowForm(false) });
        }
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Catégories" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader
                    title="Catégories"
                    description="Organisez votre catalogue"
                    actions={
                        <Button onClick={openCreate}>
                            <Plus /> Nouvelle catégorie
                        </Button>
                    }
                />

                <Card>
                    <CardContent className="p-4">
                        {categories.length === 0 ? (
                            <EmptyState icon={FolderTree} title="Aucune catégorie" />
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Nom</TableHead>
                                        <TableHead>Catégorie parente</TableHead>
                                        <TableHead className="text-right">Produits</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {categories.map((c) => (
                                        <TableRow key={c.id}>
                                            <TableCell>
                                                <span className="font-medium">{c.name}</span>
                                                <div className="text-muted-foreground text-xs">{c.slug}</div>
                                            </TableCell>
                                            <TableCell className="text-sm">{c.parent?.name ?? '—'}</TableCell>
                                            <TableCell className="text-right tabular-nums">{c.products_count}</TableCell>
                                            <TableCell>
                                                <div className="flex justify-end gap-1">
                                                    <Button variant="ghost" size="sm" onClick={() => openEdit(c)}>
                                                        Modifier
                                                    </Button>
                                                    <ConfirmButton
                                                        variant="ghost"
                                                        size="sm"
                                                        className="text-red-600"
                                                        title="Supprimer la catégorie ?"
                                                        onConfirm={() => router.delete(`/categories/${c.id}`, { preserveScroll: true })}
                                                    >
                                                        Supprimer
                                                    </ConfirmButton>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </CardContent>
                </Card>
            </div>

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>{editing ? 'Modifier la catégorie' : 'Nouvelle catégorie'}</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={submit} className="space-y-3">
                        <div>
                            <Label>Nom *</Label>
                            <Input
                                value={form.data.name}
                                onChange={(e) => {
                                    form.setData('name', e.target.value);
                                    if (!editing) {
                                        form.setData(
                                            'slug',
                                            e.target.value
                                                .toLowerCase()
                                                .normalize('NFD')
                                                .replace(/[\u0300-\u036f]/g, '')
                                                .replace(/[^a-z0-9]+/g, '-')
                                                .replace(/(^-|-$)/g, ''),
                                        );
                                    }
                                }}
                                required
                            />
                            {form.errors.name && <p className="text-xs text-red-500">{form.errors.name}</p>}
                        </div>
                        <div>
                            <Label>Slug *</Label>
                            <Input value={form.data.slug} onChange={(e) => form.setData('slug', e.target.value)} required />
                            {form.errors.slug && <p className="text-xs text-red-500">{form.errors.slug}</p>}
                        </div>
                        <div>
                            <Label>Catégorie parente</Label>
                            <select
                                value={form.data.parent_id}
                                onChange={(e) => form.setData('parent_id', e.target.value)}
                                className="bg-background h-10 w-full rounded-md border px-3 text-sm"
                            >
                                <option value="">Aucune</option>
                                {parents
                                    .filter((p) => p.id !== editing?.id)
                                    .map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.name}
                                        </option>
                                    ))}
                            </select>
                        </div>
                        <div>
                            <Label>Description</Label>
                            <textarea
                                value={form.data.description}
                                onChange={(e) => form.setData('description', e.target.value)}
                                rows={2}
                                className="bg-background w-full rounded-md border px-3 py-2 text-sm"
                            />
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={form.data.is_active} onChange={(e) => form.setData('is_active', e.target.checked)} />
                            Active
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
