import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Bell, CalendarCheck, ChevronDown, History, LifeBuoy, LogOut, Route, Truck, UserRound } from 'lucide-react';
import { authClient } from '../../lib/auth-client';
import { driverProfileQueryOptions } from '../../lib/driver-portal';
import { queryClient } from '../../lib/query-client';
import { clearPersistedQueries } from '../../lib/query-persister';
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

const PROFILE_SUBSECTIONS = ['/conductor/historial', '/conductor/notificaciones', '/conductor/soporte'];

export function DriverSidebar() {
    const navigate = useNavigate();
    const pathname = useRouterState({ select: (s) => s.location.pathname });
    const { data: profile } = useQuery(driverProfileQueryOptions());

    const logoUrl = profile?.organization.logoUrl || '/Logo-bioger.webp';
    const inProfile =
        pathname.startsWith('/conductor/perfil') || PROFILE_SUBSECTIONS.some((section) => pathname.startsWith(section));

    async function handleSignOut() {
        await authClient.signOut();
        queryClient.clear();
        await clearPersistedQueries();
        await navigate({ to: '/login' });
    }

    return (
        <>
            <SidebarHeader className="h-14 justify-center gap-0 border-b border-sidebar-border px-3 py-0">
                <div className="flex items-center gap-3">
                    <div className="flex aspect-square size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-sidebar-border/60 ring-1 ring-sidebar-border">
                        <img src={logoUrl} alt="" className="size-full object-contain" />
                    </div>
                    <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="truncate text-sm font-semibold text-foreground">
                            {profile?.organization.name || 'BIOGER 360'}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">Portal de conductores</span>
                    </div>
                </div>
            </SidebarHeader>
            <SidebarContent>
                <SidebarGroup>
                    <SidebarGroupLabel>Portal</SidebarGroupLabel>
                    <SidebarGroupContent>
                        <SidebarMenu className='gap-1'>
                            <SidebarMenuItem>
                                <SidebarMenuButton
                                    asChild
                                    isActive={pathname.startsWith('/conductor/hoy')}
                                    tooltip="Hoy"
                                >
                                    <Link to="/conductor/hoy">
                                        <CalendarCheck />
                                        <span>Hoy</span>
                                    </Link>
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                            <SidebarMenuItem>
                                <SidebarMenuButton
                                    asChild
                                    isActive={pathname.startsWith('/conductor/rutas')}
                                    tooltip="Mis rutas"
                                >
                                    <Link to="/conductor/rutas">
                                        <Route />
                                        <span>Mis rutas</span>
                                    </Link>
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                            <SidebarMenuItem>
                                <SidebarMenuButton
                                    asChild
                                    isActive={pathname.startsWith('/conductor/vehiculo')}
                                    tooltip="Mi vehículo"
                                >
                                    <Link to="/conductor/vehiculo">
                                        <Truck />
                                        <span>Mi vehículo</span>
                                    </Link>
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                            <SidebarMenuItem>
                                <Collapsible defaultOpen={inProfile} className="group/collapsible">
                                    <CollapsibleTrigger asChild>
                                        <SidebarMenuButton isActive={inProfile} tooltip="Perfil">
                                            <UserRound />
                                            <span>Perfil</span>
                                            <ChevronDown className="ml-auto size-4 transition-transform group-data-[state=open]/collapsible:rotate-180" />
                                        </SidebarMenuButton>
                                    </CollapsibleTrigger>
                                    <CollapsibleContent>
                                        <SidebarMenuSub>
                                            <SidebarMenuSubItem>
                                                <SidebarMenuSubButton
                                                    asChild
                                                    isActive={pathname.startsWith('/conductor/perfil')}
                                                >
                                                    <Link to="/conductor/perfil">
                                                        <UserRound />
                                                        <span>Mi perfil</span>
                                                    </Link>
                                                </SidebarMenuSubButton>
                                            </SidebarMenuSubItem>
                                            <SidebarMenuSubItem>
                                                <SidebarMenuSubButton
                                                    asChild
                                                    isActive={pathname.startsWith('/conductor/historial')}
                                                >
                                                    <Link to="/conductor/historial">
                                                        <History />
                                                        <span>Historial</span>
                                                    </Link>
                                                </SidebarMenuSubButton>
                                            </SidebarMenuSubItem>
                                            <SidebarMenuSubItem>
                                                <SidebarMenuSubButton
                                                    asChild
                                                    isActive={pathname.startsWith('/conductor/notificaciones')}
                                                >
                                                    <Link to="/conductor/notificaciones">
                                                        <Bell />
                                                        <span>Notificaciones</span>
                                                    </Link>
                                                </SidebarMenuSubButton>
                                            </SidebarMenuSubItem>
                                            <SidebarMenuSubItem>
                                                <SidebarMenuSubButton
                                                    asChild
                                                    isActive={pathname.startsWith('/conductor/soporte')}
                                                >
                                                    <Link to="/conductor/soporte">
                                                        <LifeBuoy />
                                                        <span>Soporte</span>
                                                    </Link>
                                                </SidebarMenuSubButton>
                                            </SidebarMenuSubItem>
                                        </SidebarMenuSub>
                                    </CollapsibleContent>
                                </Collapsible>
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
