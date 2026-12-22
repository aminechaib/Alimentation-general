import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import AppLayout from '@/layouts/app-layout';
import { type BreadcrumbItem } from '@/types';
import { Head, useForm } from '@inertiajs/react';
import { Store } from 'lucide-react';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Paramètres', href: '/settings' }];

interface Props {
    settings: {
        shop_name: string;
        shop_address: string;
        shop_phone: string;
        shop_email: string;
        currency: string;
        vat_rate: string;
        receipt_footer: string;
        receipt_width: string;
        allow_negative_stock: string;
        allow_discount: string;
        low_stock_threshold: string;
    };
}

export default function SettingsIndex({ settings }: Props) {
    const form = useForm({ settings: { ...settings } });

    const update = (key: keyof Props['settings'], value: string) => {
        form.setData('settings', { ...form.data.settings, [key]: value });
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.put('/settings', { preserveScroll: true });
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Paramètres" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader title="Paramètres" description="Configuration du magasin" />

                <form onSubmit={submit} className="grid gap-4 lg:grid-cols-2">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-base">
                                <Store className="text-primary size-4" /> Magasin
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            <div>
                                <Label>Nom du magasin</Label>
                                <Input value={form.data.settings.shop_name} onChange={(e) => update('shop_name', e.target.value)} />
                            </div>
                            <div>
                                <Label>Adresse</Label>
                                <Input value={form.data.settings.shop_address} onChange={(e) => update('shop_address', e.target.value)} />
                            </div>
                            <div>
                                <Label>Téléphone</Label>
                                <Input value={form.data.settings.shop_phone} onChange={(e) => update('shop_phone', e.target.value)} />
                            </div>
                            <div>
                                <Label>Email</Label>
                                <Input type="email" value={form.data.settings.shop_email} onChange={(e) => update('shop_email', e.target.value)} />
                            </div>
                            <div>
                                <Label>Devise</Label>
                                <Input value={form.data.settings.currency} onChange={(e) => update('currency', e.target.value)} />
                            </div>
                            <div>
                                <Label>Taux de TVA (%)</Label>
                                <Input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={form.data.settings.vat_rate}
                                    onChange={(e) => update('vat_rate', e.target.value)}
                                />
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Tickets & stock</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            <div>
                                <Label>Pied de ticket</Label>
                                <Input value={form.data.settings.receipt_footer} onChange={(e) => update('receipt_footer', e.target.value)} />
                            </div>
                            <div>
                                <Label>Largeur du ticket</Label>
                                <select
                                    value={form.data.settings.receipt_width}
                                    onChange={(e) => update('receipt_width', e.target.value)}
                                    className="bg-background h-10 w-full rounded-md border px-3 text-sm"
                                >
                                    <option value="58">58 mm</option>
                                    <option value="80">80 mm</option>
                                </select>
                            </div>
                            <div>
                                <Label>Seuil de stock bas (global)</Label>
                                <Input
                                    type="number"
                                    step="0.001"
                                    min="0"
                                    value={form.data.settings.low_stock_threshold}
                                    onChange={(e) => update('low_stock_threshold', e.target.value)}
                                />
                            </div>
                            <label className="flex items-center gap-2 rounded-lg border p-3 text-sm">
                                <input
                                    type="checkbox"
                                    checked={form.data.settings.allow_negative_stock === '1'}
                                    onChange={(e) => update('allow_negative_stock', e.target.checked ? '1' : '0')}
                                />
                                Autoriser la vente de produits à stock 0 (rupture)
                            </label>
                            <p className="text-muted-foreground text-xs">
                                Coché : les produits en rupture de stock (stock 0) peuvent être vendus. Décoché : la vente est bloquée.
                            </p>
                            <label className="flex items-center gap-2 rounded-lg border p-3 text-sm">
                                <input
                                    type="checkbox"
                                    checked={form.data.settings.allow_discount === '1'}
                                    onChange={(e) => update('allow_discount', e.target.checked ? '1' : '0')}
                                />
                                Autoriser les remises au point de vente
                            </label>
                            <p className="text-muted-foreground text-xs">
                                Décoché : le contrôle de remise est masqué au POS et les remises ne sont pas appliquées.
                            </p>
                        </CardContent>
                    </Card>

                    <div className="lg:col-span-2">
                        <Button type="submit" disabled={form.processing}>
                            Enregistrer les paramètres
                        </Button>
                    </div>
                </form>
            </div>
        </AppLayout>
    );
}
