import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/components/ui/sidebar';
import { useAuth } from '@/lib/auth';
import { type NavItem } from '@/types';
import { Link, usePage } from '@inertiajs/react';
import {
    BarChart3,
    LayoutDashboard,
    Package,
    Receipt,
    ReceiptText,
    RotateCcw,
    ScrollText,
    Settings,
    ShieldCheck,
    ShoppingBag,
    ShoppingCart,
    Store,
    Tags,
    Truck,
    UserCog,
    Users,
    Wallet,
    Warehouse,
} from 'lucide-react';
import AppLogo from './app-logo';
import { NavUser } from './nav-user';

interface GroupedNav {
    label: string;
    items: NavItem[];
}

const groups: GroupedNav[] = [
    {
        label: 'Principal',
        items: [
            { title: 'Tableau de bord', url: '/dashboard', icon: LayoutDashboard },
            { title: 'Point de vente', url: '/pos', icon: ShoppingCart, permission: 'sales.pos' },
        ],
    },
    {
        label: 'Catalogue',
        items: [
            { title: 'Produits', url: '/products', icon: Package, permission: 'products.view' },
            { title: 'Catégories', url: '/categories', icon: Tags, permission: 'categories.manage' },
            { title: 'Stock', url: '/stock', icon: Warehouse, permission: 'stock.view' },
        ],
    },
    {
        label: 'Ventes',
        items: [
            { title: 'Ventes', url: '/sales', icon: ReceiptText, permission: 'sales.view' },
            { title: 'Retours', url: '/returns', icon: RotateCcw, permission: 'returns.view' },
            { title: 'Caisse', url: '/cash', icon: Wallet, permission: 'cash.view' },
            { title: 'Clients', url: '/customers', icon: Users, permission: 'customers.view' },
        ],
    },
    {
        label: 'Achats',
        items: [
            { title: 'Fournisseurs', url: '/suppliers', icon: Truck, permission: 'suppliers.view' },
            { title: 'Achats', url: '/purchases', icon: ShoppingBag, permission: 'purchases.view' },
        ],
    },
    {
        label: 'Gestion',
        items: [
            { title: 'Dépenses', url: '/expenses', icon: Receipt, permission: 'expenses.view' },
            { title: 'Rapports', url: '/reports', icon: BarChart3, permission: 'reports.view' },
        ],
    },
    {
        label: 'Administration',
        items: [
            { title: 'Utilisateurs', url: '/users', icon: UserCog, permission: 'users.manage' },
            { title: 'Rôles', url: '/roles', icon: ShieldCheck, permission: 'roles.manage' },
            { title: 'Paramètres', url: '/settings', icon: Settings, permission: 'settings.manage' },
            { title: "Journal d'activité", url: '/activity-logs', icon: ScrollText, permission: 'logs.view' },
        ],
    },
];

export function AppSidebar() {
    const { can } = useAuth();
    const page = usePage();

    const isActive = (url: string) => page.url === url || (url !== '/dashboard' && page.url.startsWith(url));

    return (
        <Sidebar collapsible="icon" variant="inset">
            <SidebarHeader>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton size="lg" asChild>
                            <Link href="/dashboard" prefetch>
                                <AppLogo />
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>

            <SidebarContent>
                {groups.map((group) => {
                    const items = group.items.filter((item) => !item.permission || can(item.permission));
                    if (items.length === 0) return null;
                    return (
                        <SidebarGroup key={group.label} className="px-2 py-0">
                            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
                            <SidebarMenu>
                                {items.map((item) => (
                                    <SidebarMenuItem key={item.title}>
                                        <SidebarMenuButton asChild isActive={isActive(item.url)} tooltip={item.title}>
                                            <Link href={item.url} prefetch>
                                                {item.icon && <item.icon />}
                                                <span>{item.title}</span>
                                            </Link>
                                        </SidebarMenuButton>
                                    </SidebarMenuItem>
                                ))}
                            </SidebarMenu>
                        </SidebarGroup>
                    );
                })}
            </SidebarContent>

            <SidebarFooter>
                <div className="text-muted-foreground hidden px-2 pb-2 text-[10px] group-data-[collapsible=icon]:hidden">
                    <span className="inline-flex items-center gap-1">
                        <Store className="size-3" /> {page.props.name as string}
                    </span>
                </div>
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}
