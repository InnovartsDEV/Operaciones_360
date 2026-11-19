import { createFileRoute, Outlet, useRouterState } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { requireDriverSession } from '../lib/route-guards';
import { pageFade } from '../lib/motion';
import { driverProfileQueryOptions } from '../lib/driver-portal';
import { useApplyBrandingValue } from '../lib/org-branding';
import { DriverSidebar } from '../components/driver-portal/DriverSidebar';
import { OfflineBanner } from '../components/pwa/OfflineBanner';
import { InstallBanner } from '../components/pwa/InstallBanner';
import { DriverFailedActions } from '../components/driver-portal/DriverFailedActions';
import { Separator } from '../components/ui/separator';
import { HelpButton } from '../components/HelpButton';
import { SidebarProvider, Sidebar, SidebarInset, SidebarTrigger } from '../components/ui/sidebar';

export const Route = createFileRoute('/conductor')({
    beforeLoad: async ({ context }) => {
        await requireDriverSession(context.queryClient);
    },
    component: DriverShell,
});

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

function DriverShell() {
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
                    <p className="min-w-0 truncate text-sm font-medium">
                        <span className="text-muted-foreground">Portal de conductores</span>
                        <span className="mx-2 text-muted-foreground/50" aria-hidden="true">
                            /
                        </span>
                        {breadcrumbFor(pathname)}
                    </p>
                    <div className="ml-auto">
                        <HelpButton />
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
