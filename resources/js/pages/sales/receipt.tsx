import { formatCurrency, formatDateTime, formatQuantity } from '@/lib/format';
import { Head } from '@inertiajs/react';
import { useEffect } from 'react';

interface ReceiptItem {
    id: number;
    product_name: string;
    quantity: string;
    unit_price: string;
    discount: string;
    total: string;
}
interface Sale {
    id: number;
    reference: string;
    sold_at: string;
    subtotal: string;
    discount: string;
    total: string;
    paid_amount: string;
    change_amount: string;
    payment_method: string;
    items: ReceiptItem[];
    user?: { name: string } | null;
    customer?: { name: string } | null;
}
interface Shop {
    name: string;
    address: string;
    phone: string;
    footer: string;
    width: string;
    currency: string;
}

export default function Receipt({ sale, shop }: { sale: Sale; shop: Shop }) {
    const width = Number(shop.width) === 58 ? 220 : 300;

    useEffect(() => {
        if (new URLSearchParams(window.location.search).get('print') === '1') {
            const t = setTimeout(() => window.print(), 350);
            return () => clearTimeout(t);
        }
    }, []);

    return (
        <>
            <Head title={`Ticket ${sale.reference}`} />
            <style>{`
                @media print {
                    body { margin: 0; background: #fff; }
                    .no-print { display: none !important; }
                    .receipt { box-shadow: none !important; margin: 0 !important; }
                }
                @page { margin: 4mm; }
            `}</style>
            <div className="bg-muted flex min-h-screen flex-col items-center gap-4 p-4 print:bg-white print:p-0">
                <div className="no-print flex gap-2 pt-2">
                    <button onClick={() => window.print()} className="bg-primary text-primary-foreground rounded-md px-4 py-2 text-sm font-medium">
                        Imprimer
                    </button>
                    <button onClick={() => window.close()} className="rounded-md border px-4 py-2 text-sm font-medium">
                        Fermer
                    </button>
                </div>

                <div className="receipt bg-white p-3 text-black shadow-lg" style={{ width }}>
                    <div className="text-center">
                        <p className="text-base font-bold uppercase">{shop.name}</p>
                        {shop.address && <p className="text-[11px] leading-tight">{shop.address}</p>}
                        {shop.phone && <p className="text-[11px]">Tél: {shop.phone}</p>}
                    </div>

                    <div className="my-2 border-y border-dashed border-black py-1 text-[11px]">
                        <div className="flex justify-between">
                            <span>{sale.reference}</span>
                            <span>{formatDateTime(sale.sold_at)}</span>
                        </div>
                        <div className="flex justify-between">
                            <span>Caissier: {sale.user?.name ?? '—'}</span>
                            <span>{sale.customer?.name ?? 'Anonyme'}</span>
                        </div>
                    </div>

                    <table className="w-full text-[11px]">
                        <thead>
                            <tr className="border-b border-dashed border-black">
                                <th className="py-1 text-left font-semibold">Article</th>
                                <th className="py-1 text-center font-semibold">Qté</th>
                                <th className="py-1 text-right font-semibold">Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            {sale.items.map((item) => (
                                <tr key={item.id} className="align-top">
                                    <td className="py-0.5 pr-1">
                                        {item.product_name}
                                        <div className="text-[10px]">
                                            {formatCurrency(item.unit_price, shop.currency)} × {formatQuantity(item.quantity)}
                                        </div>
                                    </td>
                                    <td className="py-0.5 text-center">{formatQuantity(item.quantity)}</td>
                                    <td className="py-0.5 text-right tabular-nums">{formatCurrency(item.total, shop.currency)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    <div className="mt-2 space-y-0.5 border-t border-dashed border-black pt-1 text-[11px]">
                        <div className="flex justify-between">
                            <span>Sous-total</span>
                            <span className="tabular-nums">{formatCurrency(sale.subtotal, shop.currency)}</span>
                        </div>
                        {Number(sale.discount) > 0 && (
                            <div className="flex justify-between">
                                <span>Remise</span>
                                <span className="tabular-nums">-{formatCurrency(sale.discount, shop.currency)}</span>
                            </div>
                        )}
                        <div className="flex justify-between text-sm font-bold">
                            <span>TOTAL</span>
                            <span className="tabular-nums">{formatCurrency(sale.total, shop.currency)}</span>
                        </div>
                        <div className="flex justify-between">
                            <span>Payé ({sale.payment_method})</span>
                            <span className="tabular-nums">{formatCurrency(sale.paid_amount, shop.currency)}</span>
                        </div>
                        {Number(sale.change_amount) > 0 && (
                            <div className="flex justify-between">
                                <span>Rendu</span>
                                <span className="tabular-nums">{formatCurrency(sale.change_amount, shop.currency)}</span>
                            </div>
                        )}
                    </div>

                    <p className="mt-3 border-t border-dashed border-black pt-2 text-center text-[11px]">{shop.footer}</p>
                    <p className="mt-1 text-center text-[9px]">Merci de votre visite</p>
                </div>
            </div>
        </>
    );
}
