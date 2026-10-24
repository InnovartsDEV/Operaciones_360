import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { VehicleDocumentStatus, VehicleDocumentView } from '@repo/shared';
import { AlertCircle, Info, Truck } from 'lucide-react';
import {
    driverVehicleDocumentUrl,
    driverVehicleQueryOptions,
    useUploadDriverVehicleDocument,
} from '../../lib/driver-portal';
import { ApiError } from '../../lib/api-client';
import { summarizeVehicleDocuments, VEHICLE_DOCUMENT_STATUS_CLASS } from '../../lib/vehicle-documents';
import { cn } from '../../lib/utils';
import { VehicleDocumentsList } from '../../components/vehicle/VehicleDocumentsList';
import { VehicleDepartureSection } from '../../components/driver-portal/VehicleDepartureSection';
import { Alert, AlertDescription } from '../../components/ui/alert';
import { Badge } from '../../components/ui/badge';
import { Skeleton } from '../../components/ui/skeleton';
import { OfflineOrSkeleton } from '../../components/pwa/OfflineOrSkeleton';

export const Route = createFileRoute('/conductor/vehiculo')({
    component: DriverVehiclePage,
});

const STATUS_TILES: { status: VehicleDocumentStatus; label: string; dot: string }[] = [
    { status: 'VIGENTE', label: 'Vigentes', dot: 'bg-green-500' },
    { status: 'POR_VENCER', label: 'Por vencer', dot: 'bg-amber-500' },
    { status: 'VENCIDO', label: 'Vencidos', dot: 'bg-red-500' },
    { status: 'SIN_DOCUMENTO', label: 'Sin cargar', dot: 'bg-muted-foreground/50' },
];

function countByStatus(documents: VehicleDocumentView[]) {
    return documents.reduce<Record<VehicleDocumentStatus, number>>(
        (acc, document) => ({ ...acc, [document.status]: acc[document.status] + 1 }),
        { VIGENTE: 0, POR_VENCER: 0, VENCIDO: 0, SIN_DOCUMENTO: 0 },
    );
}

function DriverVehiclePage() {
    const { data: vehicle, isPending, error } = useQuery(driverVehicleQueryOptions());
    const upload = useUploadDriverVehicleDocument();
    const summary = vehicle ? summarizeVehicleDocuments(vehicle.documents) : null;
    const counts = vehicle ? countByStatus(vehicle.documents) : null;
    const noVehicle = !vehicle && (error as ApiError | null)?.statusCode === 404;
    const showDocumentsColumn = isPending || !!vehicle;

    return (
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 md:gap-6">
            <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-semibold text-foreground">Mi vehículo</h1>
                <p className="text-sm text-muted-foreground">
                    Salida del día y documentos del vehículo que tienes asignado.
                </p>
            </div>

            {error && !vehicle && !noVehicle && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>{(error as ApiError).message ?? 'No se pudo cargar tu vehículo.'}</AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <Skeleton className="h-32 w-full rounded-xl" />
                </OfflineOrSkeleton>
            )}

            {noVehicle && (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-12 text-center">
                    <Truck className="size-8 text-muted-foreground" aria-hidden="true" />
                    <p className="text-sm text-muted-foreground">
                        No tienes un vehículo asignado. Consulta con tu coordinación.
                    </p>
                </div>
            )}

            {vehicle && summary && counts && (
                <section
                    aria-label="Vehículo asignado"
                    className="flex flex-col gap-5 rounded-xl border border-border bg-card p-5 md:flex-row md:items-center md:justify-between md:gap-8 md:p-6"
                >
                    <div className="flex min-w-0 items-center gap-4">
                        <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground md:size-16">
                            <Truck className="size-7 md:size-8" aria-hidden="true" />
                        </span>
                        <div className="flex min-w-0 flex-col gap-1.5">
                            <p className="font-mono text-xl font-semibold tracking-wide text-foreground md:text-2xl">
                                {vehicle.plate}
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                                {vehicle.name && (
                                    <span className="truncate text-sm text-muted-foreground">{vehicle.name}</span>
                                )}
                                <Badge className={VEHICLE_DOCUMENT_STATUS_CLASS[summary.status]}>
                                    Documentos: {summary.label.toLowerCase()}
                                </Badge>
                            </div>
                        </div>
                    </div>

                    <dl className="grid grid-cols-2 gap-3 border-t border-border pt-4 sm:grid-cols-4 md:shrink-0 md:border-t-0 md:border-l md:pt-0 md:pl-6">
                        {STATUS_TILES.map(({ status, label, dot }) => (
                            <div
                                key={status}
                                className={cn(
                                    'flex min-w-24 flex-col gap-1 rounded-lg bg-muted/60 px-3 py-2.5',
                                    counts[status] === 0 && 'opacity-60',
                                )}
                            >
                                <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                    <span className={cn('size-2 rounded-full', dot)} aria-hidden="true" />
                                    {label}
                                </dt>
                                <dd className="text-2xl font-semibold leading-tight text-foreground tabular-nums">
                                    {counts[status]}
                                </dd>
                            </div>
                        ))}
                    </dl>
                </section>
            )}

            <div
                className={cn(
                    'flex flex-col gap-6',
                    showDocumentsColumn && 'lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-start',
                )}
            >
                <VehicleDepartureSection />

                {isPending && (
                    <OfflineOrSkeleton>
                        <div className="flex flex-col gap-3">
                            <Skeleton className="h-5 w-28 rounded-md" />
                            <Skeleton className="h-24 w-full rounded-xl" />
                            <Skeleton className="h-24 w-full rounded-xl" />
                            <Skeleton className="h-24 w-full rounded-xl" />
                        </div>
                    </OfflineOrSkeleton>
                )}

                {vehicle && (
                    <section aria-labelledby="vehicle-documents-title" className="flex flex-col gap-3">
                        <h2 id="vehicle-documents-title" className="text-sm font-semibold text-foreground">
                            Documentos
                        </h2>
                        <VehicleDocumentsList
                            documents={vehicle.documents}
                            fileUrl={driverVehicleDocumentUrl}
                            onUpload={(type, input) => upload.mutateAsync({ type, ...input })}
                        />
                        <p className="flex items-start gap-2 text-xs text-muted-foreground">
                            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                            Mantén los documentos al día. Son informativos y no bloquean tus servicios ni tus rutas.
                        </p>
                    </section>
                )}
            </div>
        </div>
    );
}
