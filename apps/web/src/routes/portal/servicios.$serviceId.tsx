import { createFileRoute, Link } from '@tanstack/react-router';
import { AlertCircle, ArrowRight, SearchX } from 'lucide-react';
import type { ApiError } from '../../lib/api-client';
import {
    formatServiceDate,
    formatServiceWaste,
    portalServicePhotoUrl,
    SERVICE_STATUS_LABEL,
    serviceOrigin,
    usePortalService,
} from '../../lib/portal-services';
import { Row, Section } from '../../components/portal/PortalDetailParts';
import { CollectionEvidenceDetails } from '../../components/CollectionEvidenceDetails';
import { Alert, AlertDescription } from '../../components/ui/alert';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Skeleton } from '../../components/ui/skeleton';

export const Route = createFileRoute('/portal/servicios/$serviceId')({
    component: PortalServiceDetailPage,
});

function PortalServiceDetailPage() {
    const { serviceId } = Route.useParams();
    const { data: service, error } = usePortalService(serviceId);

    if (error) {
        if ((error as ApiError).statusCode === 404) return <ServiceNotFound />;
        return (
            <div className="mx-auto flex w-full max-w-2xl flex-col gap-3">
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudo cargar el servicio.'}
                    </AlertDescription>
                </Alert>
            </div>
        );
    }

    if (!service) {
        return (
            <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
                <Skeleton className="h-20 w-full rounded-lg" />
                <Skeleton className="h-40 w-full rounded-lg" />
                <Skeleton className="h-48 w-full rounded-lg" />
            </div>
        );
    }

    return (
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
            <header className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">Servicio</p>
                    <h1 className="text-xl font-semibold tracking-tight">
                        {service.serviceNumber ?? 'Sin número'}
                    </h1>
                </div>
                <Badge variant={service.status === 'EJECUTADO' ? 'default' : 'secondary'}>
                    {SERVICE_STATUS_LABEL[service.status]}
                </Badge>
            </header>

            <Section title="Datos del servicio">
                <Row label="Fecha" value={formatServiceDate(service)} />
                <Row label="Origen" value={serviceOrigin(service)} />
                <Row
                    label="Residuos programados"
                    value={service.wastes.length > 0 ? service.wastes.map(formatServiceWaste).join(', ') : '—'}
                />
                {service.wasteRequest && (
                    <Button asChild variant="outline" className="mt-1 min-h-11 justify-between">
                        <Link to="/portal/$id" params={{ id: service.wasteRequest.id }}>
                            Ver solicitud {service.wasteRequest.folio}
                            <ArrowRight />
                        </Link>
                    </Button>
                )}
            </Section>

            {service.collectionEvidence ? (
                <Section title="Reporte de la recolección">
                    <CollectionEvidenceDetails
                        evidence={service.collectionEvidence}
                        showClient={false}
                        photoUrl={(photoId) => portalServicePhotoUrl(service.id, photoId)}
                    />
                </Section>
            ) : (
                <p className="text-sm text-muted-foreground">
                    El reporte de la recolección aparecerá aquí cuando el conductor la registre.
                </p>
            )}
        </div>
    );
}

function ServiceNotFound() {
    return (
        <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-3 py-12 text-center">
            <SearchX className="size-8 text-muted-foreground" aria-hidden="true" />
            <h1 className="text-lg font-semibold">No encontramos este servicio en tu cuenta</h1>
            <p className="max-w-sm text-sm text-muted-foreground">
                Verifica que hayas iniciado sesión con la cuenta del cliente al que se le presta el servicio.
            </p>
            <Button asChild className="min-h-11">
                <Link to="/portal/servicios">Ir a mis servicios</Link>
            </Button>
        </div>
    );
}
