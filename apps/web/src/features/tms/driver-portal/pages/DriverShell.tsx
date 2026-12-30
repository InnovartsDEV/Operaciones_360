import { Link, Outlet, useRouterState } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { pageFade } from '../../../../lib/motion';
import { driverProfileQueryOptions } from '../lib/driver-portal';
import { useApplyBrandingValue } from '../../../../lib/org-branding';
import { DriverSidebar } from '../components/DriverSidebar';
import { OfflineBanner } from '../../../../components/pwa/OfflineBanner';
import { InstallBanner } from '../../../../components/pwa/InstallBanner';
import { DriverFailedActions } from '../components/DriverFailedActions';
import { Separator } from '../../../../components/ui/separator';
import { HelpButton } from '../../../../components/HelpButton';
import { SidebarProvider, Sidebar, SidebarInset, SidebarTrigger } from '../../../../components/ui/sidebar';
import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from '../../../../components/ui/breadcrumb';

function breadcrumbFor(pathname: string): string {
    if (pathname.startsWith('/conductor/rutas/')) return 'Detalle de ruta';
    if (pathname.startsWith('/conductor/rutas')) return 'Mis rutas';
    if (pathname.startsWith('/conductor/servicios/')) return 'Detalle de servicio';
    if (pathname.startsWith('/conductor/vehiculo')) return 'Mi vehículo';
    if (pathname.startsWith('/conductor/historial')) return 'Historial';
    if (pathname.startsWith('/conductor/notificaciones')) return 'Notificaciones';
    if (pathname.startsWith('/conductor/soporte')) return 'Soporte';
    if (pathname.startsWith('/conductor/perfil')) return 'Perfil';
    return 'Hoy';
}

export function DriverShell() {
    const pathname = useRouterState({ select: (s) => s.location.pathname });
    const { data: profile } = useQuery(driverProfileQueryOptions());
    useApplyBrandingValue(profile?.organization.branding);

    return (
        <SidebarProvider>
            <Sidebar collapsible="offcanvas">
                <DriverSidebar />
            </Sidebar>
            <SidebarInset>
                <header className="sticky top-0 z-10 flex min-h-14 shrink-0 items-center gap-2 border-b border-topbar-border bg-topbar px-4 pt-[env(safe-area-inset-top)]">
                    <SidebarTrigger className="-ml-1" />
                    <Separator orientation="vertical" className="mr-2" />
                    <Breadcrumb className="min-w-0">
                        <BreadcrumbList className="flex-nowrap">
                            <span className="hidden items-center gap-1.5 sm:flex">
                                <BreadcrumbItem>
                                    <BreadcrumbLink asChild>
                                        <Link to="/conductor/hoy">Inicio</Link>
                                    </BreadcrumbLink>
                                </BreadcrumbItem>
                                <BreadcrumbSeparator />
                            </span>
                            <BreadcrumbItem className="min-w-0">
                                <BreadcrumbPage className="truncate">{breadcrumbFor(pathname)}</BreadcrumbPage>
                            </BreadcrumbItem>
                        </BreadcrumbList>
                    </Breadcrumb>
                    <div className="ml-auto">
                        <HelpButton visible={profile?.organization.wasteEnabled ?? false} />
                    </div>
                </header>
                <div className="flex flex-col gap-3 px-4 pt-4 empty:hidden md:px-6">
                    <OfflineBanner />
                    <DriverFailedActions />
                    <InstallBanner />
                </div>
                <motion.main
                    key={pathname}
                    {...pageFade}
                    className="flex min-w-0 w-full flex-1 flex-col gap-4 px-4 py-6 sm:px-6 md:py-8"
                >
                    <Outlet />
                </motion.main>
            </SidebarInset>
        </SidebarProvider>
    );
}
