import { createFileRoute, Outlet, useRouterState } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { requireClientSession } from '../lib/route-guards';
import { apiClient } from '../lib/api-client';
import { type ClientPortalOrganization } from '../lib/portal';
import { useApplyBrandingValue } from '../lib/org-branding';
import { pageFade } from '../lib/motion';
import { PortalSidebar } from '../components/portal/PortalSidebar';
import { PortalNotificationsBell } from '../components/portal/PortalNotificationsBell';
import { OfflineBanner } from '../components/pwa/OfflineBanner';
import { InstallBanner } from '../components/pwa/InstallBanner';
import { Separator } from '../components/ui/separator';
import { HelpButton } from '../components/HelpButton';
import {
    SidebarProvider,
    Sidebar,
    SidebarInset,
    SidebarTrigger,
} from '../components/ui/sidebar';

export const Route = createFileRoute('/portal')({
    beforeLoad: async ({ context, location }) => {
        await requireClientSession(context.queryClient, location.href);
    },
    component: PortalShell,
});

function PortalShell() {
    const pathname = useRouterState({ select: (s) => s.location.pathname });

    const { data: organizations } = useQuery({
        queryKey: ['client-portal-organizations'],
        queryFn: () => apiClient.get<ClientPortalOrganization[]>('/api/customer-portal/organizations'),
    });

    const branding = organizations?.length === 1 ? organizations[0].branding : null;
    useApplyBrandingValue(branding);

    const breadcrumbPart = pathname.startsWith('/portal/solicitudes/nueva')
        ? 'Nueva solicitud'
        : pathname.startsWith('/portal/pesajes')
        ? 'Pesaje'
        : pathname.startsWith('/portal/servicios')
        ? 'Servicios'
        : pathname.startsWith('/portal/flota')
        ? 'Mi flota'
        : pathname.startsWith('/portal/generadores')
        ? 'Mis generadores'
        : pathname.startsWith('/portal/certificados')
        ? 'Certificados'
        : pathname.startsWith('/portal/informes')
          ? 'Informes'
          : pathname === '/portal/' || pathname === '/portal'
            ? 'Mis solicitudes'
            : 'Detalle de solicitud';

    return (
        <SidebarProvider>
            <Sidebar collapsible="offcanvas">
                <PortalSidebar />
            </Sidebar>
            <SidebarInset>
                <header className="sticky top-0 z-10 flex min-h-14 shrink-0 items-center gap-2 border-b border-topbar-border bg-topbar px-4 pt-[env(safe-area-inset-top)]">
                    <SidebarTrigger className="-ml-1" />
                    <Separator orientation="vertical" className="mr-2" />
                    <p className="min-w-0 truncate text-sm font-medium">
                        <span className="text-muted-foreground">Portal de clientes</span>
                        <span className="mx-2 text-muted-foreground/50" aria-hidden="true">
                            /
                        </span>
                        {breadcrumbPart}
                    </p>
                    <div className="ml-auto flex items-center gap-1">
                        <HelpButton />
                        <PortalNotificationsBell />
                    </div>
                </header>
                <div className="flex flex-col gap-3 px-4 pt-4 empty:hidden md:px-6">
                    <OfflineBanner />
                    <InstallBanner />
                </div>
                <motion.main key={pathname} {...pageFade} className="flex min-w-0 w-full flex-1 flex-col gap-4 px-4 py-6 sm:px-6 md:py-8">
                    <Outlet />
                </motion.main>
            </SidebarInset>
        </SidebarProvider>
    );
}