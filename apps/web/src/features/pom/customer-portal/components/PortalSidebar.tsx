import { Link, useRouterState } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
    ChartColumn,
    ChevronDown,
    ClipboardList,
    Truck,
    Factory,
    Container,
    FileBadge2,
    Inbox,
} from 'lucide-react';
import { apiClient } from '../../../../lib/api-client';
import { NavUser } from '../../../../components/NavUser';
import { type ClientPortalOrganization } from '../../../../lib/portal';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../../../../components/ui/collapsible';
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
} from '../../../../components/ui/sidebar';
import { usePortalTerms } from '../lib/portal-terms';

export function PortalSidebar() {
    const terms = usePortalTerms();
    const pathname = useRouterState({ select: (s) => s.location.pathname });
    const { data: organizations } = useQuery({
        queryKey: ['client-portal-organizations'],
        queryFn: () => apiClient.get<ClientPortalOrganization[]>('/api/customer-portal/organizations'),
    });

    const branding = organizations?.length === 1 ? organizations[0].branding : null;
    const organizationName = organizations?.length === 1 ? organizations[0].organizationName : null;
    const logoUrl = branding?.logoUrl || '/logo-icon-128.webp';

    const inMyServices =
        pathname.startsWith('/portal/servicios') || pathname.startsWith('/portal/pesajes');

    const inMyRequests =
        pathname.startsWith('/portal/') &&
        !pathname.startsWith('/portal/certificados') &&
        !pathname.startsWith('/portal/informes') &&
        !pathname.startsWith('/portal/servicios') &&
        !pathname.startsWith('/portal/flota') &&
        !pathname.startsWith('/portal/generadores') &&
        !pathname.startsWith('/portal/pesajes');

    return (
        <>
            <SidebarHeader>
                <div className="flex items-center gap-3 border-b border-sidebar-border px-2 py-3">
                    <div className="flex aspect-square size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-sidebar-border/60 ring-1 ring-sidebar-border">
                        <img src={logoUrl} alt="" className="size-full object-contain" />
                    </div>
                    <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="truncate text-sm font-semibold text-foreground">
                            {organizationName ?? 'Operations360'}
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
                                        <SidebarMenuButton tooltip="Servicios">
                                            <ClipboardList />
                                            <span>Servicios</span>
                                            <ChevronDown className="ml-auto size-4 transition-transform group-data-[state=open]/collapsible:rotate-180" />
                                        </SidebarMenuButton>
                                    </CollapsibleTrigger>
                                    <CollapsibleContent>
                                        <SidebarMenuSub>
                                            <SidebarMenuSubItem>
                                                <SidebarMenuSubButton asChild isActive={inMyServices}>
                                                    <Link to="/portal/servicios">
                                                        <Container />
                                                        <span>Mis servicios</span>
                                                    </Link>
                                                </SidebarMenuSubButton>
                                            </SidebarMenuSubItem>
                                            <SidebarMenuSubItem>
                                                <SidebarMenuSubButton asChild isActive={pathname.startsWith('/portal/flota')}>
                                                    <Link to="/portal/flota">
                                                        <Truck />
                                                        <span>Mis flotas</span>
                                                    </Link>
                                                </SidebarMenuSubButton>
                                            </SidebarMenuSubItem>
                                            {terms.wasteEnabled && (
                                                <SidebarMenuSubItem>
                                                    <SidebarMenuSubButton
                                                        asChild
                                                        isActive={pathname.startsWith('/portal/generadores')}
                                                    >
                                                        <Link to="/portal/generadores">
                                                            <Factory />
                                                            <span>Mis generadores</span>
                                                        </Link>
                                                    </SidebarMenuSubButton>
                                                </SidebarMenuSubItem>
                                            )}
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
                            {terms.wasteEnabled && (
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
                            )}
                        </SidebarMenu>
                    </SidebarGroupContent>
                </SidebarGroup>
            </SidebarContent>
            <SidebarFooter>
                <NavUser menuItems={null} />
            </SidebarFooter>
            <SidebarRail />
        </>
    );
}