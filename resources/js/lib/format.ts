export function formatCurrency(value: number | string | null | undefined, code = 'DZD'): string {
    const n = Number(value ?? 0);
    try {
        return new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: code, maximumFractionDigits: 2 }).format(n);
    } catch {
        return `${n.toFixed(2)} ${code}`;
    }
}

export function formatNumber(value: number | string | null | undefined, digits = 2): string {
    return new Intl.NumberFormat('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Number(value ?? 0));
}

export function formatQuantity(value: number | string | null | undefined): string {
    const n = Number(value ?? 0);
    return Number.isInteger(n) ? String(n) : new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 }).format(n);
}

export function formatDate(value: string | Date | null | undefined): string {
    if (!value) return '—';
    const d = typeof value === 'string' ? new Date(value) : value;
    return new Intl.DateTimeFormat('fr-DZ', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

export function formatDateTime(value: string | Date | null | undefined): string {
    if (!value) return '—';
    const d = typeof value === 'string' ? new Date(value) : value;
    return new Intl.DateTimeFormat('fr-DZ', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d);
}

export function todayISO(): string {
    return new Date().toISOString().slice(0, 10);
}

export const statusLabels: Record<string, string> = {
    completed: 'Finalisée',
    cancelled: 'Annulée',
    refunded: 'Remboursée',
    partially_refunded: 'Partiellement remboursée',
    draft: 'Brouillon',
    ordered: 'Commandé',
    partially_received: 'Partiellement reçu',
    received: 'Reçu',
    open: 'Ouverte',
    closed: 'Clôturée',
    increase: 'Entrée',
    decrease: 'Sortie',
    damage: 'Avarié',
    expiry: 'Périmé',
    count: 'Inventaire',
};
