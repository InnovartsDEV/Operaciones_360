import { Link, getRouteApi } from '@tanstack/react-router';
import { CLIENT_DELIVERY_PENDING_LABEL, type ClientPortalServiceDetail } from '@repo/shared';
import { AlarmClock, AlertCircle, ArrowRight, CheckCircle2, ChevronLeft, Clock, SearchX, Truck } from 'lucide-react';
import type { ApiError } from '../../../../lib/api-client';
import { formatEvidenceDateTime } from '../../../../lib/collection-evidence';
import type { StatusPresentation } from '../lib/portal-status';
import { formatServiceDate, formatServiceWaste, isServiceOverdue, portalServicePhotoUrl, SERVICE_STATUS_LABEL, serviceOrigin, usePortalService } from '../lib/portal-services';
import { Row, Section, StatusIcon } from '../components/PortalDetailParts';
import { PortalStepRail, type RailStep } from '../components/PortalStatusRail';
import { PortalWeighingSection } from '../components/PortalWeighingSection';
import { CollectionEvidenceDetails } from '../../../../components/CollectionEvidenceDetails';
import { WasteRequestOverdueBadge } from '../../orders/components/waste-request-status-badge';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../../components/ui/card';
import { Skeleton } from '../../../../components/ui/skeleton';
import { usePortalTerms, type PortalTerms } from '../lib/portal-terms';

const routeApi = getRouteApi('/portal/servicios/$serviceId');

function stamp(value: string | null): string | null {
    return value ? formatEvidenceDateTime(value) : null;
}

function serviceSteps(service: ClientPortalServiceDetail, terms: PortalTerms): RailStep[] {
    const weighing = service.weighing;
    const collected = service.status === 'PENDIENTE_INGRESO' || service.status === 'EJECUTADO';
    const drafts = [
        { key: 'programado', title: 'Programado', date: formatServiceDate(service), reached: true },
        { key: 'confirmado', title: 'Confirmado', date: stamp(service.confirmedAt), reached: !!service.confirmedAt },
        { key: 'en_ruta', title: 'En ruta', date: stamp(service.startedAt), reached: !!service.startedAt },
        { key: 'en_sitio', title: 'En sitio', date: stamp(service.arrivedAt), reached: !!service.arrivedAt },
        {
            key: 'recolectado',
            title: terms.wasteEnabled ? 'Recolectado' : 'Recogido',
            date: stamp(service.completedAt),
            reached: collected,
        },
        {
            key: 'pesado',
            title: terms.wasteEnabled ? 'Pesado en planta' : 'Pesado',
            date: stamp(weighing?.entryAt ?? null),
            reached: !!weighing,
        },
        {
            key: 'completado',
            title: 'Completado',
            date: weighing?.status === 'FINALIZADO' ? stamp(weighing.exitAt) : null,
            reached: weighing?.status === 'FINALIZADO',
        },
    ];
    const lastReached = drafts.reduce((last, draft, index) => (draft.reached ? index : last), 0);
    const overdue = isServiceOverdue(service);
    return drafts.map((draft, index) => ({
        key: draft.key,
        title: draft.title,
        description: null,
        date: draft.reached ? draft.date : null,
        state:
            index <= lastReached
                ? 'done'
                : index === lastReached + 1
                  ? overdue
                      ? 'error'
                      : 'current'
                  : 'pending',
    }));
}

function servicePresentation(service: ClientPortalServiceDetail, terms: PortalTerms): StatusPresentation {
    if (isServiceOverdue(service)) {
        return {
            icon: AlarmClock,
            heading: service.isClientDelivery ? CLIENT_DELIVERY_PENDING_LABEL : 'Servicio atrasado',
            description: 'La fecha programada ya pasó y el servicio aún no se ha ejecutado. Nuestro equipo lo está gestionando.',
            tone: 'destructive',
        };
    }
    if (service.weighing?.status === 'FINALIZADO') {
        return {
            icon: CheckCircle2,
            heading: 'Servicio completado',
            description: `Tus ${terms.items} se ${terms.wasteEnabled ? 'recolectaron' : 'recogieron'} y se pesaron en planta. Consulta el reporte y el tiquete de pesaje.`,
            tone: 'primary',
        };
    }
    if (service.weighing) {
        return {
            icon: Truck,
            heading: 'En planta',
            description: terms.unloadingDescription,
            tone: 'primary',
        };
    }
    switch (service.status) {
        case 'PENDIENTE_INGRESO':
        case 'EJECUTADO':
            return {
                icon: CheckCircle2,
                heading: `${terms.pickedUpTitle} realizada`,
                description: `Recogimos tus ${terms.items}. Van camino a la planta para su pesaje.`,
                tone: 'primary',
            };
        case 'RECOLECTANDO':
            return {
                icon: Truck,
                heading: terms.wasteEnabled ? 'Recolectando' : 'Recogiendo',
                description: `El conductor está ${terms.collecting} tus ${terms.items}.`,
                tone: 'primary',
            };
        case 'EN_RUTA':
            return {
                icon: Truck,
                heading: 'Vehículo en camino',
                description: 'El conductor va camino a tu dirección.',
                tone: 'primary',
            };
        case 'CONFIRMADO':
            return {
                icon: Clock,
                heading: 'Servicio confirmado',
                description: 'La tripulación confirmó el servicio.',
                tone: 'neutral',
            };
        default:
            return {
                icon: Clock,
                heading: 'Servicio programado',
                description: `Tu servicio está agendado para el ${formatServiceDate(service)}.`,
                tone: 'neutral',
            };
    }
}

export function PortalServiceDetailPage() {
    const terms = usePortalTerms();
    const { serviceId } = routeApi.useParams();
    const { data: service, error } = usePortalService(serviceId);

    if (error) {
        if ((error as ApiError).statusCode === 404) return <ServiceNotFound />;
        return (
            <div className="mx-auto flex w-full flex-col gap-3">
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
            <div className="mx-auto flex w-full flex-col gap-4">
                <Skeleton className="h-16 w-64 rounded-lg" />
                <Skeleton className="h-48 w-full rounded-lg" />
                <Skeleton className="h-64 w-full rounded-lg" />
            </div>
        );
    }

    const presentation = servicePresentation(service, terms);
    const wastesSummary = service.wastes.map((waste) => waste.wasteTypeName ?? terms.itemTitle).join(', ');

    return (
        <div className="mx-auto flex w-full flex-col gap-4">
            <Link
                to="/portal/servicios"
                className="flex w-fit items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
                <ChevronLeft className="size-4" />
                Volver a mis servicios
            </Link>

            <div className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                    Servicio
                </span>
                <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                        {service.serviceNumber ?? 'Sin número'}
                    </h1>
                    <Badge variant={service.status === 'EJECUTADO' ? 'default' : 'secondary'}>
                        {SERVICE_STATUS_LABEL[service.status]}
                    </Badge>
                    <WasteRequestOverdueBadge overdue={isServiceOverdue(service)} label={service.isClientDelivery ? CLIENT_DELIVERY_PENDING_LABEL : 'Atrasado'} />
                </div>
                <p className="text-sm text-muted-foreground">
                    {wastesSummary || `Sin ${terms.items} programados`} · {serviceOrigin(service)}
                </p>
            </div>

            <Card>
                <CardHeader className="border-b border-border">
                    <div className="flex items-start gap-3">
                        <StatusIcon presentation={presentation} />
                        <div className="flex flex-1 flex-col gap-1 pt-0.5">
                            <CardTitle className="text-lg">{presentation.heading}</CardTitle>
                            <CardDescription className="text-[13px] leading-relaxed">
                                {presentation.description}
                            </CardDescription>
                        </div>
                    </div>
                    <div className="hidden pt-4 md:block">
                        <PortalStepRail
                            steps={serviceSteps(service, terms)}
                            orientation="horizontal"
                            showProgress
                            ariaLabel="Progreso del servicio"
                        />
                    </div>
                    <div className="pt-4 md:hidden">
                        <PortalStepRail
                            steps={serviceSteps(service, terms)}
                            orientation="vertical"
                            ariaLabel="Progreso del servicio"
                        />
                    </div>
                </CardHeader>

                <CardContent className="flex flex-col gap-6">
                    <Section title={terms.itemsTitle} hint={`${terms.itemsTitle} programados para este servicio.`} variant="inline">
                        <div className="flex flex-col gap-2 rounded-lg border border-border p-4">
                            {service.wastes.length === 0 && (
                                <p className="text-sm text-muted-foreground">Sin {terms.items} programados.</p>
                            )}
                            {service.wastes.map((waste, index) => (
                                <Row
                                    key={`${waste.wasteTypeName ?? 'residuo'}-${index}`}
                                    label={waste.wasteTypeName ?? terms.itemTitle}
                                    value={
                                        waste.quantity !== null
                                            ? `${waste.quantity.toLocaleString('es-CO')}${waste.unitName ? ` ${waste.unitName}` : ''}`
                                            : '—'
                                    }
                                    emphasis="label"
                                />
                            ))}
                        </div>
                    </Section>

                    <Section title={terms.pickupTitle} hint="Cuándo y de dónde viene este servicio." variant="inline">
                        <div className="flex flex-col gap-2 rounded-lg border border-border p-4">
                            <Row label="Fecha programada" value={formatServiceDate(service)} />
                            <Row label="Origen" value={serviceOrigin(service)} />
                            <Row label={terms.itemsTitle} value={service.wastes.map((waste) => formatServiceWaste(waste, terms)).join(', ') || '—'} />
                        </div>
                        {service.wasteRequest && (
                            <Button asChild variant="outline" className="min-h-11 justify-between">
                                <Link to="/portal/$id" params={{ id: service.wasteRequest.id }}>
                                    Ver solicitud {service.wasteRequest.folio}
                                    <ArrowRight />
                                </Link>
                            </Button>
                        )}
                    </Section>

                    {service.collectionEvidence ? (
                        <Section
                            title={`Evidencias de la ${terms.pickup}`}
                            hint="Registro fotográfico y datos del servicio realizado."
                            variant="inline"
                        >
                            <CollectionEvidenceDetails
                                evidence={service.collectionEvidence}
                                showClient={false}
                                photoUrl={(photoId) => portalServicePhotoUrl(service.id, photoId)}
                            />
                        </Section>
                    ) : (
                        <Section
                            title={`Evidencias de la ${terms.pickup}`}
                            hint="Registro fotográfico y datos del servicio realizado."
                            variant="inline"
                        >
                            <p className="text-sm text-muted-foreground">
                                El reporte de la {terms.pickup} aparecerá aquí cuando el conductor la registre.
                            </p>
                        </Section>
                    )}

                    <PortalWeighingSection weighing={service.weighing} sectionVariant="inline" />
                </CardContent>
            </Card>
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
