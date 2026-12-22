import AppLayout from '@/layouts/app-layout';
import { formatCurrency, formatQuantity } from '@/lib/format';
import { cn } from '@/lib/utils';
import { type BreadcrumbItem, type SharedData } from '@/types';
import { Head, Link, usePage } from '@inertiajs/react';
import { Banknote, CreditCard, Minus, PackageX, Plus, Printer, ScanLine, Search, ShoppingCart, Trash2, UserRound, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Point de vente', href: '/pos' }];

const EAN13 = /^\d{13}$/;

interface Product {
    id: number;
    name: string;
    barcode: string | null;
    selling_price: number;
    wholesale_price: number | null;
    stock_quantity: number;
    unit?: string | null;
    category?: string | null;
}

interface CartLine {
    product: Product;
    quantity: number;
    unit_price: number;
    discount: number;
}

interface ReceiptSale {
    id: number;
    reference: string;
    total: number | string;
    paid_amount: number | string;
    change_amount: number | string;
}

interface Session {
    id: number;
    register?: { name: string };
}

interface DraftItem {
    id: number;
    product_id: number;
    quantity: number;
    unit_price: number;
    discount: number;
    product: Product;
}

interface DraftSale {
    id: number;
    reference: string;
    customer_id: number | null;
    discount: number;
    total: number;
    items: DraftItem[];
}

interface Props {
    categories: { id: number; name: string }[];
    customers: { id: number; name: string; balance: string; credit_limit: string }[];
    openSession: Session | null;
    myOpenSession: Session | null;
    canDiscount: boolean;
    allowNegativeStock: boolean;
    canToggleNegativeStock: boolean;
    currency: string;
    drafts?: DraftSale[];
}

type PayMode = 'cash' | 'card' | 'credit';

interface Ticket {
    id: string;
    dbId: number | null;
    cart: CartLine[];
    globalDiscount: string;
    customerId: string;
    payMode: PayMode;
    cashReceived: string;
}

function makeTicket(draft?: DraftSale): Ticket {
    return {
        id: draft ? `draft-${draft.id}` : (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2)),
        dbId: draft?.id ?? null,
        cart: (draft?.items ?? []).map((item) => ({
            product: item.product,
            quantity: Number(item.quantity),
            unit_price: Number(item.unit_price),
            discount: Number(item.discount || 0),
        })),
        globalDiscount: draft?.discount ? String(draft.discount) : '',
        customerId: draft?.customer_id ? String(draft.customer_id) : '',
        payMode: 'cash',
        cashReceived: '',
    };
}

function makeInitialTickets(drafts: DraftSale[]): { tickets: Ticket[]; activeId: string } {
    if (drafts.length > 0) {
        const tickets = drafts.map((d) => makeTicket(d));
        return { tickets, activeId: tickets[0].id };
    }
    const ticket = makeTicket();
    return { tickets: [ticket], activeId: ticket.id };
}

function applyState<T>(value: T | ((prev: T) => T), prev: T): T {
    return typeof value === 'function' ? (value as (p: T) => T)(prev) : value;
}

function ticketTotal(ticket: Ticket, canDiscount: boolean, applyDiscount: boolean): number {
    const subtotal = ticket.cart.reduce((sum, l) => sum + l.unit_price * l.quantity, 0);
    const lineDiscount = ticket.cart.reduce((sum, l) => sum + Number(l.discount || 0), 0);
    const globalDiscount = canDiscount && applyDiscount ? Number(ticket.globalDiscount || 0) : 0;

    return Math.max(0, Math.round((subtotal - lineDiscount - globalDiscount) * 100) / 100);
}

function ticketItemCount(ticket: Ticket): number {
    return ticket.cart.reduce((sum, l) => sum + Number(l.quantity || 0), 0);
}

export default function PosIndex({
    categories,
    customers,
    openSession,
    myOpenSession,
    canDiscount,
    allowNegativeStock,
    canToggleNegativeStock,
    currency,
    drafts,
}: Props) {
    const { settings } = usePage<SharedData>().props;
    const cur = currency || settings?.currency || 'DZD';
    const session = myOpenSession ?? openSession;

    const barcodeRef = useRef<HTMLInputElement>(null);
    const searchRef = useRef<HTMLInputElement>(null);
    const scannerRef = useRef<HTMLDivElement>(null);
    const cartRef = useRef<HTMLDivElement>(null);

    const [barcode, setBarcode] = useState('');
    const [query, setQuery] = useState('');
    const [searchOpen, setSearchOpen] = useState(false);
    const [results, setResults] = useState<Product[]>([]);
    const [categoryId, setCategoryId] = useState<string>('');
    const [initialTicketState] = useState(() => makeInitialTickets(drafts ?? []));
    const [tickets, setTickets] = useState<Ticket[]>(initialTicketState.tickets);
    const [activeId, setActiveId] = useState<string>(initialTicketState.activeId);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [receipt, setReceipt] = useState<ReceiptSale | null>(null);
    const [negativeStockAllowed, setNegativeStockAllowed] = useState(allowNegativeStock);
    const [showRemise, setShowRemise] = useState(() => initialTicketState.tickets.some((t) => Number(t.globalDiscount) > 0));
    const [showSousTotal, setShowSousTotal] = useState(false);

    const activeTicket = tickets.find((t) => t.id === activeId) ?? tickets[0];
    const activeTicketIndex = Math.max(0, tickets.findIndex((t) => t.id === activeTicket.id));
    const saveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
    const dbIds = useRef<Record<string, number | null>>(Object.fromEntries(initialTicketState.tickets.map((t) => [t.id, t.dbId])));
    const saving = useRef<Record<string, Promise<void> | null>>({});

    const csrf = () => (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content ?? '';

    const jsonFetch = useCallback(async (url: string, init: RequestInit = {}) => {
        const res = await fetch(url, {
            credentials: 'same-origin',
            ...init,
            headers: {
                Accept: 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
                ...(init.body ? { 'Content-Type': 'application/json' } : {}),
                'X-CSRF-TOKEN': csrf(),
                ...(init.headers ?? {}),
            },
        });
        if (res.status === 419) {
            window.location.reload();
            throw new Error('Session expirée. Actualisation...');
        }
        return res;
    }, []);

    const persistDraft = useCallback(async (ticket: Ticket) => {
        const currentDbId = dbIds.current[ticket.id] ?? ticket.dbId ?? null;
        if (ticket.cart.length === 0 && !currentDbId) return;

        const run = async () => {
            try {
                if (ticket.cart.length === 0 && currentDbId) {
                    await jsonFetch(`/pos/drafts/${currentDbId}`, { method: 'DELETE' });
                    dbIds.current[ticket.id] = null;
                    setTickets((prev) => prev.map((t) => (t.id === ticket.id ? { ...t, dbId: null } : t)));
                    return;
                }

                const res = await jsonFetch('/pos/drafts', {
                    method: 'POST',
                    body: JSON.stringify({
                        draft_id: currentDbId,
                        items: ticket.cart.map((l) => ({ product_id: l.product.id, quantity: l.quantity, unit_price: l.unit_price, discount: l.discount })),
                        discount: canDiscount && showRemise ? Number(ticket.globalDiscount || 0) : 0,
                        customer_id: ticket.customerId ? Number(ticket.customerId) : null,
                        cash_register_session_id: session?.id ?? null,
                    }),
                });
                if (!res.ok) return;
                const data = await res.json();
                const draftId = (data.draft?.id as number | undefined) ?? null;
                if (draftId) {
                    dbIds.current[ticket.id] = draftId;
                    setTickets((prev) => prev.map((t) => (t.id === ticket.id ? { ...t, dbId: draftId } : t)));
                }
            } catch {
                // silent: next change will retry
            }
        };

        const prev = saving.current[ticket.id] ?? Promise.resolve();
        const next = prev.then(run, run);
        saving.current[ticket.id] = next;
        await next;
    }, [canDiscount, jsonFetch, session?.id, showRemise]);

    const scheduleSave = useCallback((ticket: Ticket) => {
        dbIds.current[ticket.id] = dbIds.current[ticket.id] ?? ticket.dbId ?? null;
        if (saveTimers.current[ticket.id]) clearTimeout(saveTimers.current[ticket.id]);
        saveTimers.current[ticket.id] = setTimeout(() => {
            void persistDraft(ticket);
        }, 700);
    }, [persistDraft]);

    useEffect(() => () => {
        Object.values(saveTimers.current).forEach(clearTimeout);
    }, []);

    const setActiveTicket = (updater: (ticket: Ticket) => Ticket) => {
        setTickets((prev) => prev.map((t) => {
            if (t.id !== activeTicket.id) return t;
            const next = updater(t);
            scheduleSave(next);
            return next;
        }));
    };

    const cart = activeTicket.cart;
    const setCart = (value: CartLine[] | ((prev: CartLine[]) => CartLine[])) =>
        setActiveTicket((t) => ({ ...t, cart: applyState(value, t.cart) }));
    const globalDiscount = activeTicket.globalDiscount;
    const setGlobalDiscount = (value: string | ((prev: string) => string)) =>
        setActiveTicket((t) => ({ ...t, globalDiscount: applyState(value, t.globalDiscount) }));
    const customerId = activeTicket.customerId;
    const setCustomerId = (value: string | ((prev: string) => string)) =>
        setActiveTicket((t) => ({ ...t, customerId: applyState(value, t.customerId) }));
    const payMode = activeTicket.payMode;
    const setPayMode = (value: PayMode | ((prev: PayMode) => PayMode)) =>
        setActiveTicket((t) => ({ ...t, payMode: applyState(value, t.payMode) }));
    const cashReceived = activeTicket.cashReceived;
    const setCashReceived = (value: string | ((prev: string) => string)) =>
        setActiveTicket((t) => ({ ...t, cashReceived: applyState(value, t.cashReceived) }));

    const focusScanner = useCallback(() => {
        requestAnimationFrame(() => barcodeRef.current?.focus());
    }, []);

    const flashNotice = useCallback((message: string) => {
        setNotice(message);
        window.setTimeout(() => setNotice((current) => (current === message ? null : current)), 2500);
    }, []);

    const toggleNegativeStock = async () => {
        const next = !negativeStockAllowed;
        setNegativeStockAllowed(next);
        setError(null);
        try {
            const res = await jsonFetch('/pos/allow-negative-stock', {
                method: 'POST',
                body: JSON.stringify({ allow: next }),
            });
            if (!res.ok) {
                setNegativeStockAllowed(!next);
                setError('Impossible de modifier le paramètre de stock.');
                return;
            }
            flashNotice(next ? 'Vente de produits à stock 0 activée.' : 'Vente de produits à stock 0 bloquée.');
        } catch (e) {
            if (e instanceof Error && e.message === 'Session expirée. Actualisation...') return;
            setNegativeStockAllowed(!next);
            setError('Erreur réseau.');
        } finally {
            focusScanner();
        }
    };

    const fetchProducts = useCallback(async (q: string, cat: string) => {
        const params = new URLSearchParams();
        if (q) params.set('q', q);
        if (cat) params.set('category_id', cat);
        try {
            const res = await jsonFetch(`/pos/products?${params.toString()}`);
            if (!res.ok) return;
            const data = await res.json();
            setResults(data.products ?? []);
        } catch {
            // ignore (stale session reload handled by jsonFetch)
        }
    }, [jsonFetch]);

    useEffect(() => {
        const t = setTimeout(() => fetchProducts(query, categoryId), 200);
        return () => clearTimeout(t);
    }, [query, categoryId, fetchProducts]);

    useEffect(() => {
        barcodeRef.current?.focus();
    }, []);

    const addProduct = (product: Product) => {
        setError(null);
        setCart((prev) => {
            const existing = prev.find((l) => l.product.id === product.id);
            if (existing) {
                return prev.map((l) => (l.product.id === product.id ? { ...l, quantity: l.quantity + 1 } : l));
            }
            return [...prev, { product, quantity: 1, unit_price: product.selling_price, discount: 0 }];
        });
    };

    const changeQty = (id: number, delta: number) => {
        setCart((prev) =>
            prev
                .map((l) => (l.product.id === id ? { ...l, quantity: Math.round((l.quantity + delta) * 1000) / 1000 } : l))
                .filter((l) => l.quantity > 0),
        );
    };

    const setQty = (id: number, value: string) => {
        const n = Number(value);
        if (Number.isNaN(n)) return;
        setCart((prev) => prev.map((l) => (l.product.id === id ? { ...l, quantity: Math.max(0, n) } : l)));
    };

    const removeLine = (id: number) => setCart((prev) => prev.filter((l) => l.product.id !== id));

    const resetSale = () => {
        const current = activeTicket;
        const dbId = dbIds.current[current.id] ?? current.dbId;
        if (dbId) {
            void jsonFetch(`/pos/drafts/${dbId}`, { method: 'DELETE' });
        }
        dbIds.current[current.id] = null;
        setTickets((prev) => prev.map((t) => (t.id === current.id ? { ...makeTicket(), id: t.id } : t)));
        setError(null);
    };

    const selectTicket = (id: string) => {
        setActiveId(id);
        setError(null);
        focusScanner();
    };

    const closeTicket = (id: string) => {
        const ticket = tickets.find((t) => t.id === id);
        const dbId = dbIds.current[id] ?? ticket?.dbId;
        if (dbId) {
            void jsonFetch(`/pos/drafts/${dbId}`, { method: 'DELETE' });
        }
        delete dbIds.current[id];
        const remaining = tickets.filter((t) => t.id !== id);
        if (remaining.length === 0) {
            const t = makeTicket();
            setTickets([t]);
            setActiveId(t.id);
        } else {
            setTickets(remaining);
            if (id === activeTicket.id) {
                setActiveId(remaining[0].id);
            }
        }
        focusScanner();
    };

    const newTicket = () => {
        if (cart.length === 0) {
            flashNotice('La vente en cours est vide.');
            focusScanner();
            return;
        }
        const ticket = makeTicket();
        setTickets((prev) => [...prev, ticket]);
        setActiveId(ticket.id);
        setError(null);
        focusScanner();
    };

    const switchTicket = (delta: number) => {
        if (tickets.length < 2) return;
        const index = tickets.findIndex((t) => t.id === activeTicket.id);
        const next = (index + delta + tickets.length) % tickets.length;
        setActiveId(tickets[next].id);
        focusScanner();
    };

    const completeActiveTicket = () => {
        const index = tickets.findIndex((t) => t.id === activeTicket.id);
        const remaining = tickets.filter((t) => t.id !== activeTicket.id);
        if (remaining.length === 0) {
            const ticket = makeTicket();
            setTickets([ticket]);
            setActiveId(ticket.id);
            return;
        }
        setTickets(remaining);
        setActiveId(remaining[Math.min(Math.max(index, 0), remaining.length - 1)].id);
    };

    const subtotal = useMemo(() => cart.reduce((sum, l) => sum + l.unit_price * l.quantity, 0), [cart]);
    const lineDiscount = useMemo(() => cart.reduce((sum, l) => sum + Number(l.discount || 0), 0), [cart]);
    const gDiscount = canDiscount && showRemise ? Number(globalDiscount || 0) : 0;
    const total = Math.max(0, Math.round((subtotal - lineDiscount - gDiscount) * 100) / 100);
    const itemCount = useMemo(() => cart.reduce((sum, l) => sum + l.quantity, 0), [cart]);
    const selectedCustomer = customers.find((c) => String(c.id) === customerId);

    const receivedNumber = cashReceived.trim() === '' ? total : Number(cashReceived);
    const effectiveReceived = Number.isFinite(receivedNumber) ? Math.max(0, receivedNumber) : total;
    const changeDue = payMode === 'cash' ? Math.max(0, Math.round((effectiveReceived - total) * 100) / 100) : 0;
    const shortfall = payMode === 'cash' ? Math.max(0, Math.round((total - effectiveReceived) * 100) / 100) : 0;

    const findAndAdd = async (code: string) => {
        try {
            const res = await fetch(`/pos/lookup?barcode=${encodeURIComponent(code)}`, { headers: { Accept: 'application/json' } });
            const data = await res.json();
            if (data.product) {
                addProduct(data.product);
                return true;
            }
        } catch {
            /* ignore */
        }
        const local = results.find((p) => p.barcode === code);
        if (local) {
            addProduct(local);
            return true;
        }
        return false;
    };

    const handleBarcodeSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const raw = (barcodeRef.current?.value ?? barcode).replace(/[\r\n\t]/g, '').trim();
        setBarcode('');

        if (raw === '') {
            if (cart.length > 0) void checkout();
            return;
        }

        if (!EAN13.test(raw)) {
            flashNotice('Code ignoré — seuls les codes EAN-13 (13 chiffres) sont acceptés.');
            focusScanner();
            return;
        }

        setError(null);
        const found = await findAndAdd(raw);
        if (!found) {
            setError(`Aucun produit trouvé pour « ${raw} ».`);
        }
        focusScanner();
    };

    const checkout = async () => {
        setError(null);
        setNotice(null);
        if (cart.length === 0) return setError('Le panier est vide.');
        if (!session) return setError('Aucune caisse ouverte. Ouvrez la caisse avant de vendre.');
        if (payMode === 'credit' && !customerId) return setError('Sélectionnez un client pour une vente à crédit.');

        let payments: { method: PayMode; amount: number }[] = [];
        if (payMode === 'credit') {
            payments = [];
        } else if (payMode === 'cash') {
            if (cashReceived.trim() !== '' && shortfall > 0 && !customerId) {
                return setError(`Montant reçu insuffisant (manque ${formatCurrency(shortfall, cur)}).`);
            }
            payments = [{ method: 'cash', amount: cashReceived.trim() === '' ? total : effectiveReceived }];
        } else {
            payments = [{ method: 'card', amount: total }];
        }

        setSubmitting(true);
        try {
            const res = await jsonFetch('/pos/checkout', {
                method: 'POST',
                body: JSON.stringify({
                    draft_id: dbIds.current[activeTicket.id] ?? activeTicket.dbId,
                    items: cart.map((l) => ({ product_id: l.product.id, quantity: l.quantity, unit_price: l.unit_price, discount: l.discount })),
                    discount: gDiscount,
                    payments,
                    customer_id: customerId ? Number(customerId) : null,
                    cash_register_session_id: session.id,
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                const msg = data.errors ? Object.values(data.errors).flat().join(' ') : data.message || 'Erreur lors de la vente.';
                setError(msg as string);
                return;
            }
            setReceipt(data.sale);
            completeActiveTicket();
            fetchProducts('', categoryId);
        } catch (e) {
            if (!(e instanceof Error) || e.message !== 'Session expirée. Actualisation...') {
                setError('Erreur réseau. Réessayez.');
            }
        } finally {
            setSubmitting(false);
        }
    };

    const actionsRef = useRef({
        checkout,
        newTicket,
        clearActive: resetSale,
        prevTicket: () => switchTicket(-1),
        nextTicket: () => switchTicket(1),
    });
    useEffect(() => {
        actionsRef.current = {
            checkout,
            newTicket,
            clearActive: resetSale,
            prevTicket: () => switchTicket(-1),
            nextTicket: () => switchTicket(1),
        };
    });

    const printReceipt = () => {
        if (!receipt) return;
        window.open(`/sales/${receipt.id}/receipt?print=1`, '_blank', 'width=420,height=650');
    };

    const closeReceipt = useCallback(() => {
        setReceipt(null);
        focusScanner();
    }, [focusScanner]);

    useEffect(() => {
        if (!receipt) return;
        const handler = (e: KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === 'Escape') {
                e.preventDefault();
                closeReceipt();
            }
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, [receipt, closeReceipt]);
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if (receipt || submitting) return;
            const tag = (e.target as HTMLElement | null)?.tagName;
            const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
            if (searchOpen) {
                if (e.key === 'Escape' || e.key === 'F4') {
                    e.preventDefault();
                    setSearchOpen(false);
                    focusScanner();
                }
                return;
            }
            if (e.key === 'F2') {
                e.preventDefault();
                setSearchOpen(true);
            } else if (e.key === 'F4') {
                e.preventDefault();
                focusScanner();
            } else if (e.key === 'F8' && !typing) {
                e.preventDefault();
                actionsRef.current.clearActive();
                focusScanner();
            } else if (e.key === 'F9') {
                e.preventDefault();
                actionsRef.current.newTicket();
            } else if (e.key === 'PageUp' && !typing) {
                e.preventDefault();
                actionsRef.current.prevTicket();
            } else if (e.key === 'PageDown' && !typing) {
                e.preventDefault();
                actionsRef.current.nextTicket();
            }
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, [searchOpen, receipt, submitting, focusScanner]);

    useEffect(() => {
        if (searchOpen) searchRef.current?.focus();
    }, [searchOpen]);

    const selectFromSearch = (product: Product) => {
        addProduct(product);
        setSearchOpen(false);
        setQuery('');
        focusScanner();
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Point de vente" />
            <div
                className="bg-muted/40 relative flex flex-col gap-2 p-2 md:p-3 lg:h-[calc(100svh-4rem)] lg:overflow-hidden"
            >
                {/* Top bar: session + scanner */}
                <div
                    ref={scannerRef}
                    className="flex shrink-0 items-center gap-2"
                    draggable
                    onDragStart={(e) => {
                        e.dataTransfer?.setData('text/plain', 'scanner');
                        scannerRef.current?.classList.add('dragging');
                    }}
                    onDragEnd={() => scannerRef.current?.classList.remove('dragging')}
                    data-order="1"
                >
                    <div className="hidden shrink-0 items-center gap-1.5 text-xs sm:flex">
                        <span className={cn('size-2 rounded-full', session ? 'bg-emerald-500' : 'bg-amber-500')} />
                        {session ? (
                            <span className="font-medium">{session.register?.name ?? 'Caisse'}</span>
                        ) : (
                            <Link href="/cash" className="text-amber-600 underline dark:text-amber-400">
                                Ouvrir la caisse
                            </Link>
                        )}
                    </div>
                    <form onSubmit={handleBarcodeSubmit} className="relative min-w-0 flex-1">
                        <ScanLine className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2" />
                        <input
                            ref={barcodeRef}
                            value={barcode}
                            onChange={(e) => setBarcode(e.target.value)}
                            placeholder="Scanner un code EAN-13 — Entrée pour vendre"
                            className="bg-background focus:ring-ring h-12 w-full rounded-lg border pr-3 pl-10 text-base font-semibold focus:ring-2 focus:outline-none"
                            autoComplete="off"
                            inputMode="numeric"
                        />
                    </form>
                    {canToggleNegativeStock && (
                        <button
                            type="button"
                            onClick={() => void toggleNegativeStock()}
                            title="Autoriser ou bloquer la vente de produits en rupture de stock"
                            className={cn(
                                'flex h-12 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold',
                                negativeStockAllowed ? 'border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-400' : 'hover:bg-muted',
                            )}
                        >
                            <PackageX className="size-4" />
                            <span className="hidden md:inline">Stock 0</span>
                            <span className={cn('rounded px-1 text-[10px]', negativeStockAllowed ? 'bg-amber-500 text-white' : 'bg-muted')}>
                                {negativeStockAllowed ? 'ON' : 'OFF'}
                            </span>
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => setSearchOpen(true)}
                        className="hover:bg-muted flex h-12 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium"
                    >
                        <Search className="size-4" />
                        <span className="hidden sm:inline">Recherche</span>
                        <kbd className="bg-muted text-muted-foreground hidden rounded px-1 text-[10px] sm:inline">F2</kbd>
                    </button>
                </div>

                {/* Status line */}
                <div className="min-h-4 shrink-0 text-xs">
                    {error ? (
                        <p className="truncate text-red-600 dark:text-red-400">{error}</p>
                    ) : notice ? (
                        <p className="text-muted-foreground truncate">{notice}</p>
                    ) : (
                        <p className="text-muted-foreground truncate">
                            EAN-13 uniquement — Entrée (panier vide) = encaisser · F9 = nouvelle vente · Page↑/↓ = changer de vente
                        </p>
                    )}
                </div>

                {/* Toggle remise & sous-total */}
                <div className="flex shrink-0 items-center gap-2 pb-1">
                    {canDiscount && (
                        <button
                            type="button"
                            role="switch"
                            aria-checked={showRemise}
                            onClick={() => {
                                const next = !showRemise;
                                setShowRemise(next);
                                if (!next) setGlobalDiscount('');
                            }}
                            className={cn(
                                'flex items-center gap-2 rounded-md border px-2 py-1 text-xs font-medium',
                                showRemise ? 'border-primary/40 bg-primary/10 text-primary' : 'hover:bg-muted',
                            )}
                            title={showRemise ? 'Désactiver la remise' : 'Activer la remise'}
                        >
                            Remise
                            <span className={cn('inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors', showRemise ? 'bg-primary' : 'bg-muted-foreground/30')}>
                                <span className={cn('size-3 rounded-full bg-white shadow-sm transition-transform', showRemise ? 'translate-x-3' : 'translate-x-0')} />
                            </span>
                        </button>
                    )}
                    <button
                        type="button"
                        role="switch"
                        aria-checked={showSousTotal}
                        onClick={() => setShowSousTotal(!showSousTotal)}
                        className={cn(
                            'flex items-center gap-2 rounded-md border px-2 py-1 text-xs font-medium',
                            showSousTotal ? 'border-primary/40 bg-primary/10 text-primary' : 'hover:bg-muted',
                        )}
                        title={showSousTotal ? 'Masquer le sous-total' : 'Afficher le sous-total'}
                    >
                        Sous-total
                        <span className={cn('inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors', showSousTotal ? 'bg-primary' : 'bg-muted-foreground/30')}>
                            <span className={cn('size-3 rounded-full bg-white shadow-sm transition-transform', showSousTotal ? 'translate-x-3' : 'translate-x-0')} />
                        </span>
                    </button>
                </div>

                {/* Open sales (tickets) */}
                <div className="flex shrink-0 items-center gap-1 overflow-x-auto pb-0.5">
                    {tickets.map((ticket, index) => (
                        <div
                            key={ticket.id}
                            className={cn(
                                'flex shrink-0 items-center rounded-md border text-xs',
                                ticket.id === activeTicket.id
                                    ? 'border-primary bg-primary/10 text-primary font-bold'
                                    : 'bg-card hover:bg-muted',
                            )}
                        >
                            <button
                                type="button"
                                onClick={() => selectTicket(ticket.id)}
                                className="flex items-center gap-1.5 px-2 py-1"
                                title={`Afficher la vente ${index + 1}`}
                            >
                                <span>Vente {index + 1}</span>
                                <span className="text-muted-foreground font-medium">{formatQuantity(ticketItemCount(ticket))} art.</span>
                                <span className="tabular-nums">{formatCurrency(ticketTotal(ticket, canDiscount, showRemise), cur)}</span>
                            </button>
                            {tickets.length > 1 && (
                                <button
                                    type="button"
                                    onClick={() => closeTicket(ticket.id)}
                                    className="px-1.5 py-1 hover:text-red-500"
                                    aria-label={`Fermer la vente ${index + 1}`}
                                    title="Fermer cette vente"
                                >
                                    <X className="size-3.5" />
                                </button>
                            )}
                        </div>
                    ))}
                    <button
                        type="button"
                        onClick={newTicket}
                        className="hover:bg-muted flex shrink-0 items-center gap-1 rounded-md border border-dashed px-2 py-1 text-xs font-semibold"
                        title="Mettre la vente en cours de côté et en démarrer une nouvelle"
                    >
                        <Plus className="size-3.5" /> Vente
                        <kbd className="bg-muted text-muted-foreground rounded px-1 text-[10px]">F9</kbd>
                    </button>
                </div>

                <div
                    ref={cartRef}
                    className="grid min-h-0 flex-1 gap-2 lg:grid-cols-[minmax(0,1fr)_300px_300px] 2xl:grid-cols-[minmax(0,1fr)_340px_340px]"
                    draggable
                    onDragStart={(e) => {
                        e.dataTransfer?.setData('text/plain', 'cart');
                        cartRef.current?.classList.add('dragging');
                    }}
                    onDragEnd={() => cartRef.current?.classList.remove('dragging')}
                    data-order="2"
                >
                    {/* Cart */}
                    <div className="bg-card flex min-h-0 flex-col overflow-hidden rounded-xl border">
                        <div className="flex shrink-0 items-center justify-between border-b px-3 py-2">
                            <span className="flex items-center gap-2 text-base font-bold">
                                <ShoppingCart className="size-5" /> Vente {activeTicketIndex + 1}
                                <span className="bg-primary/15 text-primary rounded-full px-2.5 py-0.5 text-sm font-bold">
                                    {formatQuantity(itemCount)} article(s)
                                </span>
                            </span>
                            {cart.length > 0 && (
                                <button type="button" onClick={resetSale} className="text-muted-foreground text-xs hover:text-red-500">
                                    Vider (F8)
                                </button>
                            )}
                        </div>

                        <div className="min-h-0 flex-1 overflow-y-auto">
                            {cart.length === 0 ? (
                                <div className="flex h-full min-h-[120px] flex-col items-center justify-center gap-2 p-6 text-center">
                                    <ScanLine className="text-muted-foreground/40 size-10" />
                                    <p className="text-muted-foreground text-sm">Scannez un produit pour commencer</p>
                                </div>
                            ) : (
                                <div>
                                    {cart.map((line) => (
                                        <div
                                            key={line.product.id}
                                            className="border-primary/50 bg-primary/[0.05] hover:bg-primary/10 flex items-center gap-2 border-b border-l-4 px-3 py-2.5 last:border-b-0"
                                        >
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-base leading-tight font-bold md:text-lg">{line.product.name}</p>
                                                <p className="text-foreground/70 text-sm font-semibold">
                                                    {formatCurrency(line.unit_price, cur)} × {formatQuantity(line.quantity)}
                                                </p>
                                            </div>
                                            <div className="flex shrink-0 items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => changeQty(line.product.id, -1)}
                                                    className="hover:bg-muted flex size-9 items-center justify-center rounded-md border-2"
                                                >
                                                    <Minus className="size-4" />
                                                </button>
                                                <input
                                                    value={line.quantity}
                                                    onChange={(e) => setQty(line.product.id, e.target.value)}
                                                    className="h-9 w-12 rounded-md border-2 text-center text-base font-bold tabular-nums"
                                                    inputMode="decimal"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => changeQty(line.product.id, 1)}
                                                    className="hover:bg-muted flex size-9 items-center justify-center rounded-md border-2"
                                                >
                                                    <Plus className="size-4" />
                                                </button>
                                            </div>
                                            <div className="text-primary w-24 shrink-0 text-right text-lg font-extrabold tabular-nums md:text-xl">
                                                {formatCurrency(line.unit_price * line.quantity - Number(line.discount || 0), cur)}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => removeLine(line.product.id)}
                                                className="shrink-0 rounded p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                                                aria-label="Supprimer"
                                            >
                                                <Trash2 className="size-5" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Totals */}
                        <div className="shrink-0 space-y-1.5 border-t p-3">
                            {showSousTotal && (
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">Sous-total</span>
                                    <span className="font-semibold tabular-nums">{formatCurrency(subtotal, cur)}</span>
                                </div>
                            )}
                            {canDiscount && showRemise && (
                                <div className="flex items-center justify-between gap-2 text-sm">
                                    <span className="text-muted-foreground">Remise</span>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={globalDiscount}
                                        onChange={(e) => setGlobalDiscount(e.target.value)}
                                        placeholder="0.00"
                                        className="h-8 w-24 rounded border px-2 text-right text-sm tabular-nums"
                                    />
                                </div>
                            )}
                            <div className="bg-primary/10 mt-1 flex items-center justify-between rounded-lg px-3 py-2">
                                <span className="text-lg font-bold">TOTAL</span>
                                <span className="text-primary text-3xl font-extrabold tracking-tight tabular-nums md:text-4xl">
                                    {formatCurrency(total, cur)}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Payment panel */}
                    <div className="bg-card flex min-h-0 flex-col gap-2 overflow-y-auto rounded-xl border p-3">
                        <div>
                            <label className="text-muted-foreground mb-1 flex items-center gap-1 text-[11px] font-medium uppercase">
                                <UserRound className="size-3" /> Client
                            </label>
                            <select
                                value={customerId}
                                onChange={(e) => setCustomerId(e.target.value)}
                                className="bg-background h-9 w-full rounded-md border px-2 text-sm"
                            >
                                <option value="">Client de passage (espèces)</option>
                                {customers.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                        {Number(c.balance) > 0 ? ` — dette ${formatCurrency(c.balance, cur)}` : ''}
                                    </option>
                                ))}
                            </select>
                            {selectedCustomer && (
                                <p className="text-muted-foreground mt-1 text-[11px]">
                                    Dette actuelle :{' '}
                                    <span className={cn('font-semibold', Number(selectedCustomer.balance) > 0 ? 'text-red-500' : '')}>
                                        {formatCurrency(selectedCustomer.balance, cur)}
                                    </span>
                                    {Number(selectedCustomer.credit_limit) > 0 && (
                                        <> · Plafond {formatCurrency(selectedCustomer.credit_limit, cur)}</>
                                    )}
                                </p>
                            )}
                        </div>

                        <div>
                            <span className="text-muted-foreground mb-1 block text-[11px] font-medium uppercase">Paiement</span>
                            <div className="grid grid-cols-3 gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setPayMode('cash')}
                                    className={cn(
                                        'flex flex-col items-center justify-center gap-0.5 rounded-lg border py-1.5 text-xs font-medium transition-colors',
                                        payMode === 'cash' ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-muted',
                                    )}
                                >
                                    <Banknote className="size-4" /> Espèces
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPayMode('card')}
                                    className={cn(
                                        'flex flex-col items-center justify-center gap-0.5 rounded-lg border py-1.5 text-xs font-medium transition-colors',
                                        payMode === 'card' ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-muted',
                                    )}
                                >
                                    <CreditCard className="size-4" /> Carte
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPayMode('credit')}
                                    disabled={!customerId}
                                    className={cn(
                                        'flex flex-col items-center justify-center gap-0.5 rounded-lg border py-1.5 text-xs font-medium transition-colors',
                                        payMode === 'credit' ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-muted',
                                        !customerId && 'cursor-not-allowed opacity-40',
                                    )}
                                >
                                    <UserRound className="size-4" /> Crédit
                                </button>
                            </div>
                        </div>

                        {payMode === 'cash' && (
                            <div className="grid grid-cols-2 gap-1.5">
                                <div>
                                    <label className="text-muted-foreground mb-1 block text-[11px] font-medium uppercase">Reçu</label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={cashReceived}
                                        onChange={(e) => setCashReceived(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                if (cashReceived.trim() === '') {
                                                    setCashReceived(total.toString());
                                                }
                                                void checkout();
                                            }
                                        }}
                                        placeholder={total ? total.toString() : '0.00'}
                                        className="bg-background h-9 w-full rounded-md border px-2 text-right text-sm tabular-nums"
                                        inputMode="decimal"
                                    />
                                </div>
                                <div>
                                    <span className="text-muted-foreground mb-1 block text-[11px] font-medium uppercase">
                                        {shortfall > 0 ? 'Manque' : 'À rendre'}
                                    </span>
                                    <div
                                        className={cn(
                                            'flex h-9 items-center justify-end rounded-md px-2 text-sm font-semibold tabular-nums',
                                            shortfall > 0 ? 'bg-amber-500/10 text-amber-600' : 'bg-emerald-500/10 text-emerald-600',
                                        )}
                                    >
                                        {formatCurrency(shortfall > 0 ? shortfall : changeDue, cur)}
                                    </div>
                                </div>
                            </div>
                        )}

                        {payMode === 'credit' && selectedCustomer && (
                            <div className="rounded-lg bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-700 dark:text-amber-400">
                                Vente à crédit pour <span className="font-semibold">{selectedCustomer.name}</span> — dette après vente :{' '}
                                <span className="font-semibold">{formatCurrency(Number(selectedCustomer.balance) + total, cur)}</span>
                            </div>
                        )}

                        <button
                            type="button"
                            onClick={() => void checkout()}
                            disabled={submitting || cart.length === 0}
                            className="bg-primary text-primary-foreground hover:bg-primary/90 mt-auto flex min-h-20 w-full flex-col items-center justify-center gap-0.5 rounded-xl text-lg font-bold transition-colors disabled:opacity-40"
                        >
                            <span className="flex items-center gap-2">
                                {submitting
                                    ? 'Validation…'
                                    : payMode === 'credit'
                                        ? 'Vendre à crédit'
                                        : payMode === 'card'
                                            ? 'Payer par carte'
                                            : 'Encaisser'}
                                <span className="text-2xl font-extrabold tabular-nums">{formatCurrency(total, cur)}</span>
                            </span>
                            <span className="text-primary-foreground/80 text-[10px] font-medium">
                                {payMode === 'cash' ? 'Entrée · valider' : payMode === 'credit' ? 'Client requis' : 'Carte'}
                            </span>
                        </button>

                        <p className="text-muted-foreground text-center text-[10px] leading-tight">
                            Entrée (panier vide) encaisser · F2 recherche · F4 scanner · F8 vider · F9 nouvelle vente · Page↑/↓
                        </p>
                    </div>

                    {/* Persistent side table for unfinished sales */}
                    <aside className="bg-card flex min-h-[240px] min-w-0 flex-col overflow-hidden rounded-xl border lg:min-h-0">
                        <div className="flex shrink-0 items-center justify-between border-b px-3 py-3">
                            <div className="min-w-0">
                                <h2 className="flex items-center gap-2 text-sm font-bold">
                                    <ShoppingCart className="size-4" />
                                    Ventes en cours
                                </h2>
                                <p className="text-muted-foreground mt-0.5 text-[11px]">
                                    {tickets.length} brouillon{tickets.length > 1 ? 's' : ''} · sauvegardé en base
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={newTicket}
                                className="bg-primary text-primary-foreground hover:bg-primary/90 flex shrink-0 items-center gap-1 rounded-md px-2.5 py-2 text-xs font-semibold"
                                title="Mettre cette vente de côté et en créer une nouvelle"
                            >
                                <Plus className="size-3.5" /> Nouvelle
                            </button>
                        </div>

                        <div className="min-h-0 flex-1 overflow-auto">
                            <table className="w-full border-collapse text-xs">
                                <thead className="bg-muted/60 sticky top-0 z-10">
                                    <tr className="text-muted-foreground text-left">
                                        <th className="px-2 py-2 font-semibold">Vente</th>
                                        <th className="px-2 py-2 text-right font-semibold">Articles</th>
                                        <th className="px-2 py-2 text-right font-semibold">Total</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {tickets.map((ticket, index) => {
                                        const isActive = ticket.id === activeTicket.id;
                                        return (
                                            <tr
                                                key={ticket.id}
                                                className={cn(
                                                    'border-t transition-colors',
                                                    isActive ? 'bg-primary/10' : 'hover:bg-muted/70',
                                                )}
                                            >
                                                <td colSpan={3} className="p-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => selectTicket(ticket.id)}
                                                        aria-current={isActive ? 'true' : undefined}
                                                        className="grid w-full grid-cols-[minmax(0,1fr)_64px_100px] items-center gap-2 px-2 py-3 text-left"
                                                    >
                                                        <span className="flex min-w-0 items-center gap-1.5">
                                                            <span className={cn(
                                                                'size-2 shrink-0 rounded-full',
                                                                isActive ? 'bg-primary' : 'bg-muted-foreground/40',
                                                            )} />
                                                            <span className="truncate font-semibold">
                                                                Vente {index + 1}{isActive ? ' · Active' : ''}
                                                            </span>
                                                        </span>
                                                        <span className="text-right tabular-nums">
                                                            {formatQuantity(ticketItemCount(ticket))}
                                                        </span>
                                                        <span className="text-right font-semibold tabular-nums">
                                                            {formatCurrency(ticketTotal(ticket, canDiscount, showRemise), cur)}
                                                        </span>
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        <div className="border-t p-2.5">
                            <p className="text-muted-foreground text-[10px] leading-relaxed">
                                Cliquez sur une ligne pour reprendre la vente. Les brouillons sont enregistrés en base et restent disponibles après actualisation, changement de page ou redémarrage.
                            </p>
                        </div>
                    </aside>
                </div>
            </div>

            {/* Manual product search overlay */}
            {searchOpen && (
                <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-3 pt-[8vh]">
                    <div className="bg-card flex max-h-[82svh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border shadow-2xl">
                        <div className="flex items-center gap-2 border-b p-2.5">
                            <Search className="text-muted-foreground size-4 shrink-0" />
                            <input
                                ref={searchRef}
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Rechercher un produit par nom, code ou SKU…"
                                className="bg-background focus:ring-ring h-9 flex-1 rounded-md border px-2 text-sm focus:ring-2 focus:outline-none"
                            />
                            <button
                                type="button"
                                onClick={() => {
                                    setSearchOpen(false);
                                    focusScanner();
                                }}
                                className="hover:bg-muted rounded p-1.5"
                            >
                                <X className="size-4" />
                            </button>
                        </div>
                        <div className="flex shrink-0 flex-wrap gap-1 border-b px-2.5 py-1.5">
                            <button
                                type="button"
                                onClick={() => setCategoryId('')}
                                className={cn(
                                    'rounded-full border px-2.5 py-0.5 text-xs',
                                    categoryId === '' ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted',
                                )}
                            >
                                Tous
                            </button>
                            {categories.map((c) => (
                                <button
                                    key={c.id}
                                    type="button"
                                    onClick={() => setCategoryId(String(c.id))}
                                    className={cn(
                                        'rounded-full border px-2.5 py-0.5 text-xs',
                                        categoryId === String(c.id) ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted',
                                    )}
                                >
                                    {c.name}
                                </button>
                            ))}
                        </div>
                        <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
                            {results.length === 0 ? (
                                <p className="text-muted-foreground p-6 text-center text-sm">Aucun produit.</p>
                            ) : (
                                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                                    {results.map((product) => {
                                        const out = product.stock_quantity <= 0 && !negativeStockAllowed;
                                        return (
                                            <button
                                                key={product.id}
                                                type="button"
                                                disabled={out}
                                                onClick={() => selectFromSearch(product)}
                                                className={cn(
                                                    'hover:border-primary hover:bg-primary/5 flex flex-col gap-1 rounded-lg border p-2.5 text-left transition-colors',
                                                    out && 'cursor-not-allowed opacity-50',
                                                )}
                                            >
                                                <span className="line-clamp-2 text-sm leading-tight font-medium">{product.name}</span>
                                                <span className="text-muted-foreground text-[11px]">{product.barcode}</span>
                                                <span className="mt-auto flex items-center justify-between">
                                                    <span className="text-primary text-sm font-semibold">
                                                        {formatCurrency(product.selling_price, cur)}
                                                    </span>
                                                    <span
                                                        className={cn(
                                                            'text-[11px]',
                                                            product.stock_quantity <= 0 ? 'text-red-500' : 'text-muted-foreground',
                                                        )}
                                                    >
                                                        {formatQuantity(product.stock_quantity)} {product.unit ?? ''}
                                                    </span>
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {receipt && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
                    <div className="bg-card w-full max-w-sm rounded-xl p-5 shadow-xl">
                        <div className="mb-3 flex items-center justify-between">
                            <h3 className="text-lg font-semibold">Vente enregistrée</h3>
                            <button onClick={closeReceipt} className="hover:bg-muted rounded p-1">
                                <X className="size-4" />
                            </button>
                        </div>
                        <div className="space-y-1 rounded-lg border p-3 text-sm">
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">Référence</span>
                                <span className="font-medium">{receipt.reference}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">Total</span>
                                <span className="font-semibold">{formatCurrency(receipt.total, cur)}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">Payé</span>
                                <span>{formatCurrency(receipt.paid_amount, cur)}</span>
                            </div>
                            {Number(receipt.change_amount) > 0 && (
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">Rendu</span>
                                    <span>{formatCurrency(receipt.change_amount, cur)}</span>
                                </div>
                            )}
                        </div>
                        <div className="mt-4 flex gap-2">
                            <button
                                onClick={printReceipt}
                                className="bg-primary text-primary-foreground flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium"
                            >
                                <Printer className="size-4" /> Imprimer
                            </button>
                            <button onClick={closeReceipt} className="hover:bg-muted flex-1 rounded-md border px-3 py-2 text-sm font-medium">
                                Nouvelle vente (Entrée)
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
