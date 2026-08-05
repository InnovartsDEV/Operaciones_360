import type { ReactNode } from 'react';
import { Link, useRouterState } from '@tanstack/react-router';
import { motion } from 'motion/react';
import { pageFade } from '../lib/motion';
import {
    LayoutGrid,
    SlidersHorizontal,
    Users,
    ShieldCheck,
    History,
    UserCog,
    MapPin,
    Warehouse,
    Scale as ScaleIcon,
    Settings,
    ChevronRight,
    Contact,
    ClipboardList,
} from 'lucide-react';
import { usePermissions } from '../lib/permissions';
import { OrgSwitcher } from './OrgSwitcher';
import { NavUser } from './NavUser';
import { ChatWidget } from './chat/ChatWidget';
import {
    SidebarProvider,
    Sidebar,
    SidebarHeader,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupLabel,
    SidebarGroupContent,
    SidebarMenu,
    SidebarMenuItem,
    SidebarMenuButton,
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
    icon: typeof LayoutGrid;
    resource?: string;
    superadminOnly?: boolean;
};

type NavGroup = {
    label: string;
    defaultOpen: boolean;
    items: NavLink[];
};

const NAV_GROUPS: NavGroup[] = [
    {
        label: 'Operación',
        defaultOpen: true,
        items: [
            { to: '/areas', label: 'Áreas', icon: LayoutGrid, resource: 'area' },
            { to: '/zones', label: 'Zonas', icon: MapPin, resource: 'zone' },
            { to: '/disposal-sites', label: 'Sitios de disposición', icon: Warehouse, resource: 'disposalSite' },
            { to: '/scales', label: 'Básculas', icon: ScaleIcon, resource: 'scale' },
            { to: '/clients', label: 'Clientes', icon: Contact, resource: 'client' },
            { to: '/waste-requests', label: 'Solicitudes de recolección', icon: ClipboardList, resource: 'wasteRequest' },
            { to: '/parameters', label: 'Parámetros', icon: SlidersHorizontal, resource: 'parameter' },
        ],
    },
    {
        label: 'Administración',
        defaultOpen: true,
        items: [
            { to: '/members', label: 'Miembros', icon: Users, resource: 'member' },
            { to: '/roles', label: 'Roles', icon: ShieldCheck, resource: 'ac' },
            { to: '/audit-log', label: 'Auditoría', icon: History, resource: 'auditLog' },
        ],
    },
    {
        label: 'Plataforma',
        defaultOpen: false,
        items: [
            { to: '/users', label: 'Usuarios', icon: UserCog, superadminOnly: true },
            { to: '/system-settings', label: 'Parámetros del sistema', icon: Settings, superadminOnly: true },
        ],
    },
];

export type BreadcrumbSegment = { label: string; to?: string };

export function AppLayout({ children, breadcrumbs }: { children: ReactNode; breadcrumbs: BreadcrumbSegment[] }) {
    const pathname = useRouterState({ select: (s) => s.location.pathname });
    const { canAny, isSuperAdmin } = usePermissions();

    const visibleGroups = NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((link) => {
            if (link.superadminOnly) return isSuperAdmin;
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
                    {visibleGroups.map((group) => {
                        const isGroupActive = group.items.some((item) => pathname.startsWith(item.to));
                        return (
                            <Collapsible
                                key={group.label}
                                defaultOpen={group.defaultOpen || isGroupActive}
                                className="group/collapsible"
                            >
                                <SidebarGroup>
                                    <SidebarGroupLabel asChild>
                                        <CollapsibleTrigger className="flex w-full items-center">
                                            {group.label}
                                            <ChevronRight className="ml-auto transition-transform group-data-[state=open]/collapsible:rotate-90" />
                                        </CollapsibleTrigger>
                                    </SidebarGroupLabel>
                                    <CollapsibleContent>
                                        <SidebarGroupContent>
                                            <SidebarMenu>
                                                {group.items.map((link) => {
                                                    const isActive = pathname.startsWith(link.to);
                                                    return (
                                                        <SidebarMenuItem key={link.to}>
                                                            <SidebarMenuButton
                                                                asChild
                                                                isActive={isActive}
                                                                tooltip={link.label}
                                                            >
                                                                <Link to={link.to}>
                                                                    <link.icon />
                                                                    <span>{link.label}</span>
                                                                </Link>
                                                            </SidebarMenuButton>
                                                        </SidebarMenuItem>
                                                    );
                                                })}
                                            </SidebarMenu>
                                        </SidebarGroupContent>
                                    </CollapsibleContent>
                                </SidebarGroup>
                            </Collapsible>
                        );
                    })}
                </SidebarContent>

                <SidebarFooter>
                    <NavUser />
                </SidebarFooter>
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
                <motion.main key={pathname} {...pageFade} className="flex flex-1 flex-col gap-4 p-4 md:p-6">
                    {children}
                </motion.main>
            </SidebarInset>
            <ChatWidget />
        </SidebarProvider>
    );
}
