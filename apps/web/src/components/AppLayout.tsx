import type { ReactNode } from 'react';
import { Link, useRouterState } from '@tanstack/react-router';
import { motion } from 'motion/react';
import { pageFade } from '../lib/motion';
import {
    LayoutGrid,
    Users,
    ChevronRight,
    Server,
    LandPlot,
    Map,
    Warehouse,
    Scale,
    Building2,
    Tag,
    Beaker,
    ClipboardList,
    SlidersHorizontal,
    UserCircle,
    ShieldCheck,
    History,
    UserCog,
    Settings,
    Palette,
    Truck,
    Route as RouteIcon,
    CalendarDays,
    type LucideIcon,
} from 'lucide-react';
import { usePermissions } from '../lib/permissions';
import { useApplyBranding } from '../lib/org-branding';
import { OrgSwitcher } from './OrgSwitcher';
import { NavUser } from './NavUser';
import { ChatWidget } from './chat/ChatWidget';
import {
    SidebarProvider,
    Sidebar,
    SidebarHeader,
    SidebarContent,
    SidebarFooter,
    SidebarRail,
    SidebarGroup,
    SidebarGroupContent,
    SidebarMenu,
    SidebarMenuItem,
    SidebarMenuButton,
    SidebarMenuSub,
    SidebarMenuSubItem,
    SidebarMenuSubButton,
    SidebarInset,
    SidebarTrigger,
} from './ui/sidebar';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './ui/collapsible';
import { Separator } from './ui/separator';
import {
    Breadcrumb,
    BreadcrumbList,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from './ui/breadcrumb';

type NavLink = {
    to: string;
    label: string;
    icon: LucideIcon;
    resource?: string;
    superadminOnly?: boolean;
    adminOnly?: boolean;
};

type NavGroup = {
    label: string;
    icon: LucideIcon;
    defaultOpen: boolean;
    items: NavLink[];
};

const NAV_GROUPS: NavGroup[] = [
    {
        label: 'Operación',
        icon: LayoutGrid,
        defaultOpen: true,
        items: [
            { to: '/areas', label: 'Áreas', icon: LandPlot, resource: 'area' },
            { to: '/zones', label: 'Zonas', icon: Map, resource: 'zone' },
            { to: '/disposal-sites', label: 'Celdas de disposición', icon: Warehouse, resource: 'disposalSite' },
            { to: '/scales', label: 'Básculas', icon: Scale, resource: 'scale' },
            { to: '/clients', label: 'Clientes', icon: Building2, resource: 'client' },
            { to: '/tariffs', label: 'Tarifas', icon: Tag, resource: 'tariff' },
            { to: '/treatments', label: 'Tratamientos', icon: Beaker, resource: 'treatment' },
            { to: '/waste-requests', label: 'Solicitudes', icon: ClipboardList, resource: 'wasteRequest' },
            { to: '/parameters', label: 'Parámetros', icon: SlidersHorizontal, resource: 'parameter' },
            { to: '/vehicles', label: 'Vehículos', icon: Truck, resource: 'vehicle' },
            { to: '/fixed-routes', label: 'Rutas fijas', icon: RouteIcon, resource: 'fixedRoute' },
            { to: '/route-schedule', label: 'Programación', icon: CalendarDays, resource: 'fixedRoute' },
        ],
    },
    {
        label: 'Administración',
        icon: Users,
        defaultOpen: true,
        items: [
            { to: '/members', label: 'Miembros', icon: UserCircle, resource: 'member' },
            { to: '/roles', label: 'Roles', icon: ShieldCheck, resource: 'ac' },
            { to: '/audit-log', label: 'Auditoría', icon: History, resource: 'auditLog' },
            { to: '/branding', label: 'Apariencia', icon: Palette, adminOnly: true },
        ],
    },
    {
        label: 'Plataforma',
        icon: Server,
        defaultOpen: false,
        items: [
            { to: '/users', label: 'Usuarios', icon: UserCog, superadminOnly: true },
            { to: '/system-settings', label: 'Parámetros del sistema', icon: Settings, superadminOnly: true },
        ],
    },
];

export type BreadcrumbSegment = { label: string; to?: string };

export function AppLayout({
    children,
    breadcrumbs,
}: {
    children: ReactNode;
    breadcrumbs: BreadcrumbSegment[];
}) {
    const pathname = useRouterState({ select: (s) => s.location.pathname });
    const { canAny, isSuperAdmin, role } = usePermissions();
    useApplyBranding();

    const visibleGroups = NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((link) => {
            if (link.superadminOnly) return isSuperAdmin;
            if (link.adminOnly) {
                const roles = (role ?? '').split(',').map((r) => r.trim());
                return isSuperAdmin || roles.includes('admin');
            }
            if (link.resource) return canAny(link.resource);
            return true;
        }),
    })).filter((group) => group.items.length > 0);

    return (
        <SidebarProvider>
            <Sidebar collapsible="icon">
                <SidebarHeader>
                    <OrgSwitcher />
                </SidebarHeader>

                <SidebarContent>
                    <SidebarGroup>
                        <SidebarGroupContent>
                            <SidebarMenu>
                                {visibleGroups.map((group) => {
                                    const isGroupActive = group.items.some((item) =>
                                        pathname.startsWith(item.to),
                                    );
                                    return (
                                        <Collapsible
                                            key={group.label}
                                            asChild
                                            defaultOpen={group.defaultOpen || isGroupActive}
                                            className="group/collapsible"
                                        >
                                            <SidebarMenuItem>
                                                <CollapsibleTrigger asChild>
                                                    <SidebarMenuButton tooltip={group.label}>
                                                        <group.icon />
                                                        <span>{group.label}</span>
                                                        <ChevronRight className="ml-auto transition-transform group-data-[state=open]/collapsible:rotate-90" />
                                                    </SidebarMenuButton>
                                                </CollapsibleTrigger>
                                                <CollapsibleContent>
                                                    <SidebarMenuSub>
                                                        {group.items.map((link) => (
                                                            <SidebarMenuSubItem key={link.to}>
                                                                <SidebarMenuSubButton
                                                                    asChild
                                                                    isActive={pathname.startsWith(link.to)}
                                                                >
                                                                    <Link to={link.to}>
                                                                        <link.icon />
                                                                        <span>{link.label}</span>
                                                                    </Link>
                                                                </SidebarMenuSubButton>
                                                            </SidebarMenuSubItem>
                                                        ))}
                                                    </SidebarMenuSub>
                                                </CollapsibleContent>
                                            </SidebarMenuItem>
                                        </Collapsible>
                                    );
                                })}
                            </SidebarMenu>
                        </SidebarGroupContent>
                    </SidebarGroup>
                </SidebarContent>

                <SidebarFooter>
                    <NavUser />
                </SidebarFooter>
                <SidebarRail />
            </Sidebar>

            <SidebarInset>
                <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-4">
                    <SidebarTrigger className="-ml-1" />
                    <Separator orientation="vertical" className="mr-2" />
                    <Breadcrumb>
                        <BreadcrumbList>
                            {breadcrumbs.map((segment, index) => {
                                const isLast = index === breadcrumbs.length - 1;
                                return (
                                    <span key={segment.label} className="flex items-center gap-1.5">
                                        <BreadcrumbItem>
                                            {isLast || !segment.to ? (
                                                <BreadcrumbPage>{segment.label}</BreadcrumbPage>
                                            ) : (
                                                <BreadcrumbLink asChild>
                                                    <Link to={segment.to}>{segment.label}</Link>
                                                </BreadcrumbLink>
                                            )}
                                        </BreadcrumbItem>
                                        {!isLast && <BreadcrumbSeparator />}
                                    </span>
                                );
                            })}
                        </BreadcrumbList>
                    </Breadcrumb>
                </header>
                <motion.main
                    key={pathname}
                    {...pageFade}
                    className="flex flex-1 flex-col gap-4 p-4 md:p-6"
                >
                    {children}
                </motion.main>
            </SidebarInset>
            <ChatWidget />
        </SidebarProvider>
    );
}
