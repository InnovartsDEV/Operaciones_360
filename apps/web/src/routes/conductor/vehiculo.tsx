import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Info, Truck } from 'lucide-react';
import {
    driverVehicleDocumentUrl,
    driverVehicleQueryOptions,
    useUploadDriverVehicleDocument,
} from '../../lib/driver-portal';
import { ApiError } from '../../lib/api-client';
import { summarizeVehicleDocuments, VEHICLE_DOCUMENT_STATUS_CLASS } from '../../lib/vehicle-documents';
import { VehicleDocumentsList } from '../../components/vehicle/VehicleDocumentsList';
import { VehicleDepartureSection } from '../../components/driver-portal/VehicleDepartureSection';
import { Alert, AlertDescription } from '../../components/ui/alert';
import { Badge } from '../../components/ui/badge';
import { Skeleton } from '../../components/ui/skeleton';
import { OfflineOrSkeleton } from '../../components/pwa/OfflineOrSkeleton';

export const Route = createFileRoute('/conductor/vehiculo')({
    component: DriverVehiclePage,
});

function DriverVehiclePage() {
    const { data: vehicle, isPending, error } = useQuery(driverVehicleQueryOptions());
    const upload = useUploadDriverVehicleDocument();
    const summary = vehicle ? summarizeVehicleDocuments(vehicle.documents) : null;
    const noVehicle = !vehicle && (error as ApiError | null)?.statusCode === 404;

    return (
        <>
            <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-semibold text-foreground">Mi vehículo</h1>
                <p className="text-sm text-muted-foreground">
                    Salida del día y documentos del vehículo que tienes asignado.
                </p>
            </div>

            <VehicleDepartureSection />

            {error && !vehicle && !noVehicle && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudo cargar tu vehículo.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-3">
                        <Skeleton className="h-20 w-full rounded-xl" />
                        <Skeleton className="h-24 w-full rounded-xl" />
                        <Skeleton className="h-24 w-full rounded-xl" />
                        <Skeleton className="h-24 w-full rounded-xl" />
                    </div>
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

            {vehicle && summary && (
                <div className="flex flex-col gap-5 md:grid md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] md:items-start md:gap-6">
                    <section
                        aria-label="Vehículo asignado"
                        className="flex items-center gap-4 rounded-xl border border-border bg-card p-4 md:flex-col md:items-start md:p-5"
                    >
                        <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                            <Truck className="size-6" aria-hidden="true" />
                        </span>
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <p className="font-mono text-lg font-semibold tracking-wide text-foreground">
                                {vehicle.plate}
                            </p>
                            {vehicle.name && <p className="truncate text-sm text-muted-foreground">{vehicle.name}</p>}
                            <Badge className={`mt-1 ${VEHICLE_DOCUMENT_STATUS_CLASS[summary.status]}`}>
                                {summary.label}
                            </Badge>
                        </div>
                    </section>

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
                </div>
            )}
        </>
    );
}
