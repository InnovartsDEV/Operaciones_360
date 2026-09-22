import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
    ChartColumn,
    ChevronDown,
    ClipboardList,
    FileBadge2,
    Inbox,
    LogOut,
} from 'lucide-react';
import { authClient } from '../../lib/auth-client';
import { apiClient } from '../../lib/api-client';
import { queryClient } from '../../lib/query-client';
import { clearPersistedQueries } from '../../lib/query-persister';
import { type ClientPortalOrganization } from '../../lib/portal';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible';
import {
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupContent,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarMenuSub,
    SidebarMenuSubButton,
    SidebarMenuSubItem,
    SidebarRail,
} from '../ui/sidebar';

export function PortalSidebar() {
    const navigate = useNavigate();
    const pathname = useRouterState({ select: (s) => s.location.pathname });
    const { data: organizations } = useQuery({
        queryKey: ['client-portal-organizations'],
        queryFn: () => apiClient.get<ClientPortalOrganization[]>('/api/client-portal/organizations'),
    });

    const branding = organizations?.length === 1 ? organizations[0].branding : null;
    const organizationName = organizations?.length === 1 ? organizations[0].organizationName : null;
    const logoUrl = branding?.logoUrl || '/Logo.webp';

    const inMyRequests =
        pathname.startsWith('/portal/') &&
        !pathname.startsWith('/portal/certificados') &&
        !pathname.startsWith('/portal/informes');

    async function handleSignOut() {
        await authClient.signOut();
        queryClient.clear();
        await clearPersistedQueries();
        await navigate({ to: '/login' });
    }

    return (
        <>
            <SidebarHeader>
                <div className="flex items-center gap-3 border-b border-sidebar-border px-2 py-3">
                    <div className="flex aspect-square size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-sidebar-border/60 ring-1 ring-sidebar-border">
                        <img src={logoUrl} alt="" className="size-full object-contain" />
                    </div>
                    <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="truncate text-sm font-semibold text-foreground">
                            {organizationName ?? 'OPERATIONS 360'}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">Portal de clientes</span>
                    </div>
                </div>
            </SidebarHeader>
            <SidebarContent>
                <SidebarGroup>
                    <SidebarGroupLabel>Portal</SidebarGroupLabel>
                    <SidebarGroupContent>
                        <SidebarMenu>
                            <SidebarMenuItem>
                                <Collapsible defaultOpen className="group/collapsible">
                                    <CollapsibleTrigger asChild>
                                        <SidebarMenuButton tooltip="Solicitudes">
                                            <ClipboardList />
                                            <span>Solicitudes</span>
                                            <ChevronDown className="ml-auto size-4 transition-transform group-data-[state=open]/collapsible:rotate-180" />
                                        </SidebarMenuButton>
                                    </CollapsibleTrigger>
                                    <CollapsibleContent>
                                        <SidebarMenuSub>
                                            <SidebarMenuSubItem>
                                                <SidebarMenuSubButton asChild isActive={inMyRequests}>
                                                    <Link to="/portal">
                                                        <Inbox />
                                                        <span>Mis solicitudes</span>
                                                    </Link>
                                                </SidebarMenuSubButton>
                                            </SidebarMenuSubItem>
                                        </SidebarMenuSub>
                                    </CollapsibleContent>
                                </Collapsible>
                            </SidebarMenuItem>
                            <SidebarMenuItem>
                                <SidebarMenuButton
                                    asChild
                                    isActive={pathname.startsWith('/portal/certificados')}
                                    tooltip="Certificados"
                                >
                                    <Link to="/portal/certificados">
                                        <FileBadge2 />
                                        <span>Certificados</span>
                                    </Link>
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                            <SidebarMenuItem>
                                <SidebarMenuButton
                                    asChild
                                    isActive={pathname.startsWith('/portal/informes')}
                                    tooltip="Informes"
                                >
                                    <Link to="/portal/informes">
                                        <ChartColumn />
                                        <span>Informes</span>
                                    </Link>
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                        </SidebarMenu>
                    </SidebarGroupContent>
                </SidebarGroup>
            </SidebarContent>
            <SidebarFooter>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton onClick={handleSignOut} tooltip="Cerrar sesión">
                            <LogOut />
                            <span>Cerrar sesión</span>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarFooter>
            <SidebarRail />
        </>
    );
}