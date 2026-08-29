import type { ReactNode } from 'react';
import { Link, useRouterState } from '@tanstack/react-router';
import { motion } from 'motion/react';
import { pageFade } from '../lib/motion';
import {
    LayoutGrid,
    Users,
    Server,
    Sparkles,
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
    IdCard,
    Factory,
    Route as RouteIcon,
    CalendarDays,
    FileText,
    BarChart3,
    type LucideIcon,
} from 'lucide-react';
import { usePermissions } from '../lib/permissions';
import { useApplyBranding } from '../lib/org-branding';
import { authClient } from '../lib/auth-client';
import { OrgSwitcher } from './OrgSwitcher';
import { NavUser } from './NavUser';
import { SidebarTree } from './SidebarTree';
import {
    SidebarProvider,
    Sidebar,
    SidebarHeader,
    SidebarContent,
    SidebarFooter,
    SidebarRail,
    SidebarInset,
    SidebarTrigger,
} from './ui/sidebar';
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
    resource?: string | string[];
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
            { to: '/assistant', label: 'Asistente IA', icon: Sparkles },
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
            { to: '/drivers', label: 'Conductores', icon: IdCard, resource: 'driver' },
            {
                to: '/transportation-companies',
                label: 'Empresas de transporte',
                icon: Factory,
                resource: 'transportationCompany',
            },
            { to: '/fixed-routes', label: 'Rutas fijas', icon: RouteIcon, resource: 'fixedRoute' },
            { to: '/route-schedule', label: 'Programación', icon: CalendarDays, resource: 'fixedRoute' },
            { to: '/forms', label: 'Formularios', icon: FileText, resource: ['form', 'formSubmission'] },
        ],
    },
    {
        label: 'Administración',
        icon: Users,
        defaultOpen: true,
        items: [
            { to: '/members', label: 'Miembros', icon: UserCircle, resource: 'member' },
            { to: '/roles', label: 'Roles', icon: ShieldCheck, resource: 'ac' },
            { to: '/reports', label: 'Reportes', icon: BarChart3, resource: 'reports' },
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
    const { data: session } = authClient.useSession();
    const { data: activeOrganization } = authClient.useActiveOrganization();
    useApplyBranding();

    const roles = (role ?? '').split(',').map((r) => r.trim());
    const isOrgAdmin = isSuperAdmin || roles.includes('admin');

    const visibleGroups = NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((link) => {
            if (link.superadminOnly) return isSuperAdmin;
            if (link.adminOnly) return isOrgAdmin;
            if (link.resource) {
                const resources = Array.isArray(link.resource) ? link.resource : [link.resource];
                return resources.some((resource) => canAny(resource));
            }
            return true;
        }),
    })).filter((group) => group.items.length > 0);

    return (
        <SidebarProvider>
            <Sidebar collapsible="offcanvas">
                <SidebarHeader>
                    <OrgSwitcher />
                </SidebarHeader>

                <SidebarContent>
                    {session?.user.id && (
                        <SidebarTree
                            key={`${activeOrganization?.id ?? 'none'}-${session.user.id}`}
                            userId={session.user.id}
                            groups={visibleGroups}
                            pathname={pathname}
                            canCustomize={isOrgAdmin}
                        />
                    )}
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
        </SidebarProvider>
    );
}
