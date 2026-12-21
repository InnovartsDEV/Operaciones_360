import { Link, getRouteApi } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { NET_WEIGHT_METHOD_LABEL, PARK_ENTRY_TYPE_LABEL, type ClientPortalWeighing, type ClientPortalWeighingService, type DisposalTripStatus } from '@repo/shared';
import { AlertCircle, ArrowRight, ChevronLeft, Download, Info, SearchX } from 'lucide-react';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { portalDateTime, portalWeight } from '../../../../lib/portal';
import { usePortalTicketNumberFormatter } from '../../../../lib/ticket-number';
import { portalWeighingPhotoUrl } from '../../../../lib/collection-evidence';
import { portalWeighingTicketUrl } from '../lib/portal-services';
import { Row, Section } from '../components/PortalDetailParts';
import { CollectionEvidenceDetails } from '../../../../components/CollectionEvidenceDetails';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { Skeleton } from '../../../../components/ui/skeleton';
import { usePortalTerms } from '../lib/portal-terms';

const routeApi = getRouteApi('/portal/pesajes/$tripId');

const PENDING = 'Pendiente';
const EMPTY = '—';

const STATUS_LABEL: Record<DisposalTripStatus, string> = {
    PENDIENTE_INGRESO: 'Pendiente de ingreso',
    EN_PLANTA: 'En planta',
    FINALIZADO: 'Finalizado',
};



export function PortalWeighingPage() {
    const { tripId } = routeApi.useParams();

    const { data: weighing, error } = useQuery({
        queryKey: ['client-portal-weighing', tripId],
        queryFn: () =>
            apiClient.get<ClientPortalWeighing>(`/api/customer-portal/weighings/${encodeURIComponent(tripId)}`),
        retry: (failureCount, err) => (err as ApiError).statusCode !== 404 && failureCount < 2,
    });
    const formatTicket = usePortalTicketNumberFormatter(weighing?.organizationId);

    if (error) {
        if ((error as ApiError).statusCode === 404) return <WeighingNotFound />;
        return (
            <div className="mx-auto flex w-full flex-col gap-3">
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudo cargar el pesaje.'}
                    </AlertDescription>
                </Alert>
            </div>
        );
    }

    if (!weighing) {
        return (
            <div className="mx-auto flex w-full flex-col gap-4">
                <Skeleton className="h-20 w-full rounded-lg" />
                <Skeleton className="h-48 w-full rounded-lg" />
                <Skeleton className="h-40 w-full rounded-lg" />
            </div>
        );
    }

    const finalized = weighing.status === 'FINALIZADO';
    const usesTare = weighing.netWeightMethod === 'ENTRADA_TARA';

    return (
        <div className="mx-auto flex w-full flex-col gap-4">
            <Link
                to="/portal/servicios"
                className="flex w-fit items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
                <ChevronLeft className="size-4" />
                Volver a mis servicios
            </Link>
            <header className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">Tiquete de pesaje</p>
                    <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-xl font-semibold tracking-tight">
                            {weighing.ticketNumber !== null
                                ? `No. ${formatTicket(weighing.ticketNumber)}`
                                : 'Sin número'}
                        </h1>
                        <Badge variant={finalized ? 'default' : 'secondary'}>{STATUS_LABEL[weighing.status]}</Badge>
                    </div>
                </div>
                <Button variant="outline" className="min-h-11" asChild>
                    <a
                        href={portalWeighingTicketUrl(weighing.tripId, finalized ? 'exit' : 'entry')}
                        target="_blank"
                        rel="noreferrer"
                    >
                        <Download />
                        Descargar tiquete
                    </a>
                </Button>
            </header>

            {weighing.sharedTrip && (
                <Alert>
                    <Info />
                    <AlertDescription>
                        Viaje compartido con otros clientes: los pesos corresponden al viaje completo.
                    </AlertDescription>
                </Alert>
            )}

            <Section title="Pesaje">
                <Row label="Placa" value={weighing.plate} />
                <Row
                    label="Tipo de ingreso"
                    value={
                        weighing.parkEntryTypes.length > 0
                            ? weighing.parkEntryTypes.map((type) => PARK_ENTRY_TYPE_LABEL[type]).join(' / ')
                            : EMPTY
                    }
                />
                <Row label="Tipo de vehículo" value={weighing.vehicleTypeName ?? EMPTY} />
                <Row label="Conductor" value={weighing.driverName ?? EMPTY} />
                <Row
                    label="Fecha peso 1"
                    value={weighing.entryAt ? portalDateTime.format(new Date(weighing.entryAt)) : EMPTY}
                />
                <Row
                    label="Peso 1"
                    value={weighing.entryWeight !== null ? portalWeight(weighing.entryWeight) : EMPTY}
                />
                <Row
                    label={usesTare ? 'Fecha fin del pesaje' : 'Fecha peso 2'}
                    value={weighing.exitAt ? portalDateTime.format(new Date(weighing.exitAt)) : PENDING}
                />
                {usesTare ? (
                    <Row
                        label="Tara del vehículo"
                        value={weighing.tareWeight !== null ? portalWeight(weighing.tareWeight) : PENDING}
                    />
                ) : (
                    <Row
                        label="Peso 2"
                        value={weighing.exitWeight !== null ? portalWeight(weighing.exitWeight) : PENDING}
                    />
                )}
                <Row
                    label="Peso neto"
                    value={weighing.netWeight !== null ? portalWeight(weighing.netWeight) : PENDING}
                />
                {weighing.netWeightMethod && (
                    <Row label="Método de cálculo" value={NET_WEIGHT_METHOD_LABEL[weighing.netWeightMethod]} />
                )}
            </Section>

            {weighing.services.map((service, index) => (
                <WeighingServiceCard
                    key={service.scheduledServiceId}
                    tripId={weighing.tripId}
                    service={service}
                    title={weighing.services.length > 1 ? `Servicio ${index + 1}` : 'Servicio'}
                />
            ))}
        </div>
    );
}

function WeighingServiceCard({
    tripId,
    service,
    title,
}: {
    tripId: string;
    service: ClientPortalWeighingService;
    title: string;
}) {
    const terms = usePortalTerms();
    return (
        <>
            <Section title={title}>
                <Row label={terms.itemTitle} value={service.wasteTypeName ?? EMPTY} />
                <Row
                    label="Generador"
                    value={
                        service.generatorDocument
                            ? `${service.generatorName} (${service.generatorDocument})`
                            : service.generatorName
                    }
                />
                <Row label="Origen" value={service.originName ?? EMPTY} />
                <Row label="Tratamiento" value={service.treatmentName ?? EMPTY} />
                <Row label="Destino" value={service.disposalSiteName ?? EMPTY} />
                {service.manifestNumber && <Row label="Manifiesto" value={service.manifestNumber} />}
                {service.wasteRequest && (
                    <Button asChild variant="outline" className="mt-1 min-h-11 justify-between">
                        <Link to="/portal/$id" params={{ id: service.wasteRequest.id }}>
                            Ver solicitud {service.wasteRequest.folio}
                            <ArrowRight />
                        </Link>
                    </Button>
                )}
            </Section>
            {service.collectionEvidence && (
                <Section title={`Evidencias de la ${terms.pickup}`}>
                    <CollectionEvidenceDetails
                        evidence={service.collectionEvidence}
                        showClient={false}
                        photoUrl={(photoId) =>
                            portalWeighingPhotoUrl(tripId, service.scheduledServiceId, photoId)
                        }
                    />
                </Section>
            )}
        </>
    );
}

function WeighingNotFound() {
    return (
        <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-3 py-12 text-center">
            <SearchX className="size-8 text-muted-foreground" aria-hidden="true" />
            <h1 className="text-lg font-semibold">No encontramos este pesaje en tu cuenta</h1>
            <p className="max-w-sm text-sm text-muted-foreground">
                Verifica que hayas iniciado sesión con la cuenta del cliente al que se le prestó el servicio.
            </p>
            <Button asChild className="min-h-11">
                <Link to="/portal">Ir a mis solicitudes</Link>
            </Button>
        </div>
    );
}
