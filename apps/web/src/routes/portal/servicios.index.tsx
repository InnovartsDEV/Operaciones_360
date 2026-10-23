import { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import type { ClientPortalService, ClientPortalServiceTab } from '@repo/shared';
import { AlertCircle, CalendarClock, ChevronRight } from 'lucide-react';
import type { ApiError } from '../../lib/api-client';
import {
    formatServiceDate,
    formatServiceWaste,
    isServiceOverdue,
    SERVICE_STATUS_LABEL,
    serviceOrigin,
    usePortalServices,
} from '../../lib/portal-services';
import { Alert, AlertDescription } from '../../components/ui/alert';
import { Badge } from '../../components/ui/badge';
import { WasteRequestOverdueBadge } from '../../components/waste-request-status-badge';
import { Card } from '../../components/ui/card';
import { Skeleton } from '../../components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs';

const EMPTY_MESSAGE: Record<ClientPortalServiceTab, string> = {
    activos: 'No tienes servicios activos en este momento.',
    realizados: 'No tienes servicios realizados en los últimos 90 días.',
};

export const Route = createFileRoute('/portal/servicios/')({
    component: PortalServicesPage,
});

function PortalServicesPage() {
    const [tab, setTab] = useState<ClientPortalServiceTab>('activos');

    return (
        <div className="mx-auto flex w-full flex-col gap-4">
            <header>
                <h1 className="text-xl font-semibold tracking-tight">Mis servicios</h1>
                <p className="text-sm text-muted-foreground">
                    Servicios programados de tus solicitudes y rutas fijas.
                </p>
            </header>
            <Tabs value={tab} onValueChange={(value) => setTab(value as ClientPortalServiceTab)}>
                <TabsList>
                    <TabsTrigger value="activos" className="min-h-9">
                        Activos
                    </TabsTrigger>
                    <TabsTrigger value="realizados" className="min-h-9">
                        Realizados
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="activos">
                    <ServiceList tab="activos" />
                </TabsContent>
                <TabsContent value="realizados">
                    <ServiceList tab="realizados" />
                </TabsContent>
            </Tabs>
        </div>
    );
}

function ServiceList({ tab }: { tab: ClientPortalServiceTab }) {
    const { data: services, error } = usePortalServices(tab);

    if (error) {
        return (
            <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>
                    {(error as ApiError).message ?? 'No se pudieron cargar los servicios.'}
                </AlertDescription>
            </Alert>
        );
    }

    if (!services) {
        return (
            <div className="flex flex-col gap-2">
                <Skeleton className="h-20 w-full rounded-lg" />
                <Skeleton className="h-20 w-full rounded-lg" />
                <Skeleton className="h-20 w-full rounded-lg" />
            </div>
        );
    }

    if (services.length === 0) {
        return (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
                <CalendarClock className="size-8 text-muted-foreground" aria-hidden="true" />
                <p className="text-sm text-muted-foreground">{EMPTY_MESSAGE[tab]}</p>
            </div>
        );
    }

    return (
        <ul className="flex flex-col gap-2">
            {services.map((service) => (
                <li key={service.id}>
                    <ServiceRow service={service} />
                </li>
            ))}
        </ul>
    );
}

function ServiceRow({ service }: { service: ClientPortalService }) {
    const wastes = service.wastes.map(formatServiceWaste).join(', ');
    return (
        <Card size="sm" className="rounded-lg p-0 transition-colors hover:bg-accent/50">
            <Link
                to="/portal/servicios/$serviceId"
                params={{ serviceId: service.id }}
                className="flex min-h-11 items-center gap-3 px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg"
            >
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium">
                            {service.serviceNumber ? `Servicio ${service.serviceNumber}` : 'Servicio'}
                        </span>
                        <Badge variant={service.status === 'EJECUTADO' ? 'default' : 'secondary'}>
                            {SERVICE_STATUS_LABEL[service.status]}
                        </Badge>
                        <WasteRequestOverdueBadge overdue={isServiceOverdue(service)} label="Atrasado" />
                    </div>
                    <p className="text-[13px] text-muted-foreground">
                        {formatServiceDate(service)} · {serviceOrigin(service)}
                    </p>
                    {wastes && <p className="truncate text-[13px] text-foreground">{wastes}</p>}
                </div>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
        </Card>
    );
}
