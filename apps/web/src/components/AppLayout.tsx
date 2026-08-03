import type { ReactNode } from 'react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Organization } from '@repo/shared';
import { toast } from 'sonner';
import { motion } from 'motion/react';
import { pageFade } from '../lib/motion';
import {
    Building2,
    LayoutGrid,
    SlidersHorizontal,
    Users,
    ShieldCheck,
    Lock,
    LogOut,
    Flame,
    History,
    LifeBuoy,
    UserCog,
    MapPin,
    Warehouse,
    Scale as ScaleIcon,
    Settings,
} from 'lucide-react';
import { authClient } from '../lib/auth-client';
import { apiClient } from '../lib/api-client';
import { sessionQueryKey } from '../lib/session';
import { isSuperAdmin } from '../lib/roles';
import { ChatWidget } from './chat/ChatWidget';
import {
    SidebarProvider,
    Sidebar,
    SidebarHeader,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarMenu,
    SidebarMenuItem,
    SidebarMenuButton,
    SidebarInset,
    SidebarTrigger,
} from './ui/sidebar';
import { Separator } from './ui/separator';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import {
    Breadcrumb,
    BreadcrumbList,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from './ui/breadcrumb';

const NAV_LINKS = [
    { to: '/organizations', label: 'Organizaciones', icon: Building2 },
    { to: '/areas', label: 'Áreas', icon: LayoutGrid },
    { to: '/zones', label: 'Zonas', icon: MapPin },
    { to: '/disposal-sites', label: 'Sitios de disposición', icon: Warehouse },
    { to: '/scales', label: 'Básculas', icon: ScaleIcon },
    { to: '/parameters', label: 'Parámetros', icon: SlidersHorizontal },
    { to: '/members', label: 'Miembros', icon: Users },
    { to: '/roles', label: 'Roles', icon: ShieldCheck },
    { to: '/audit-log', label: 'Auditoría', icon: History },
    { to: '/settings/security', label: 'Seguridad', icon: Lock },
    { to: '/users', label: 'Usuarios', icon: UserCog, superadminOnly: true },
    { to: '/system-settings', label: 'Parámetros del sistema', icon: Settings, superadminOnly: true },
] as const;

export type BreadcrumbSegment = {
    label: string;
    to?: string;
};

export function AppLayout({
    children,
    breadcrumbs,
}: {
    children: ReactNode;
    breadcrumbs: BreadcrumbSegment[];
}) {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const pathname = useRouterState({ select: (s) => s.location.pathname });
    const { data: activeOrganization } = authClient.useActiveOrganization();
    const { data: session } = authClient.useSession();
    const superAdmin = isSuperAdmin(session?.user.role);

    const { data: allOrganizations } = useQuery({
        queryKey: ['admin-organizations'],
        queryFn: () => apiClient.get<Organization[]>('/api/admin/organizations'),
        enabled: superAdmin,
    });

    const switchSupportOrg = useMutation({
        mutationFn: async (organizationId: string) => {
            await apiClient.post(`/api/admin/organizations/${organizationId}/access`);
            const { error } = await authClient.organization.setActive({ organizationId });
            if (error) throw error;
        },
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
            toast.success('Cambiaste de organización (modo soporte).');
            await navigate({ to: '/organizations' });
        },
        onError: (error) => {
            toast.error((error as { message?: string }).message ?? 'No se pudo cambiar de organización.');
        },
    });

    async function handleSignOut() {
        await authClient.signOut();
        await navigate({ to: '/login' });
    }

    return (
        <SidebarProvider>
            <Sidebar collapsible="icon">
                <SidebarHeader>
                    <div className="flex items-center gap-2 px-2 py-1.5">
                        <Flame className="size-5 shrink-0 text-primary" aria-hidden="true" />
                        <div className="flex min-w-0 flex-col group-data-[collapsible=icon]:hidden">
                            <span className="truncate text-sm font-semibold text-foreground">
                                {activeOrganization?.name ?? 'AuthModule'}
                            </span>
                            <span className="truncate text-xs text-muted-foreground">Panel operativo</span>
                        </div>
                    </div>

                    {superAdmin && (
                        <div className="flex flex-col gap-1.5 px-2 pb-1.5 group-data-[collapsible=icon]:hidden">
                            <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                                <LifeBuoy className="size-3.5" aria-hidden="true" />
                                Modo soporte
                            </span>
                            <Select
                                value={activeOrganization?.id ?? ''}
                                onValueChange={(organizationId) => switchSupportOrg.mutate(organizationId)}
                                disabled={switchSupportOrg.isPending}
                            >
                                <SelectTrigger size="sm" className="w-full">
                                    <SelectValue placeholder="Elegir organización" />
                                </SelectTrigger>
                                <SelectContent>
                                    {allOrganizations?.map((org) => (
                                        <SelectItem key={org.id} value={org.id}>
                                            {org.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                </SidebarHeader>

                <SidebarContent>
                    <SidebarGroup>
                        <SidebarMenu>
                            {NAV_LINKS.filter((link) => !('superadminOnly' in link) || superAdmin).map((link) => {
                                const isActive = pathname.startsWith(link.to);
                                return (
                                    <SidebarMenuItem key={link.to}>
                                        <SidebarMenuButton asChild isActive={isActive} tooltip={link.label}>
                                            <Link to={link.to}>
                                                <link.icon />
                                                <span>{link.label}</span>
                                            </Link>
                                        </SidebarMenuButton>
                                    </SidebarMenuItem>
                                );
                            })}
                        </SidebarMenu>
                    </SidebarGroup>
                </SidebarContent>

                <SidebarFooter>
                    <div className="flex items-center gap-2 px-2 py-1.5 group-data-[collapsible=icon]:hidden">
                        <div className="flex min-w-0 flex-col">
                            <span className="truncate text-sm font-medium text-foreground">
                                {session?.user.name ?? session?.user.email}
                            </span>
                            {session?.user.name && (
                                <span className="truncate text-xs text-muted-foreground">{session.user.email}</span>
                            )}
                        </div>
                    </div>
                    <SidebarMenu>
                        <SidebarMenuItem>
                            <SidebarMenuButton tooltip="Cerrar sesión" onClick={handleSignOut}>
                                <LogOut />
                                <span>Cerrar sesión</span>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                    </SidebarMenu>
                </SidebarFooter>
            </Sidebar>

            <SidebarInset>
                <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-4">
                    <SidebarTrigger className="-ml-1" />
                    <Separator orientation="vertical" className="mr-2 cursor-pointer" />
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
