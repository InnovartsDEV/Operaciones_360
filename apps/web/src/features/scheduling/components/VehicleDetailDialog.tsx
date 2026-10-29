import { vehicleNeedsTare, type Vehicle } from '@repo/shared';
import { AlertCircle, Loader2 } from 'lucide-react';
import type { ApiError } from '@/lib/api-client';
import { summarizeVehicleDocuments, VEHICLE_DOCUMENT_STATUS_CLASS } from '@/lib/vehicle-documents';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { VehicleDocumentsList } from '@/components/vehicle/VehicleDocumentsList';
import { useDeleteVehicleDocument, useUploadVehicleDocument, useVehicle, vehicleDocumentUrl } from '../api/hooks';

export function VehicleDetailDialog({
    vehicle: initial,
    vehicleTypeName,
    canManageDocuments,
    onClose,
}: {
    vehicle: Vehicle;
    vehicleTypeName: string;
    canManageDocuments: boolean;
    onClose: () => void;
}) {
    const { data: vehicle = initial, error, isFetching } = useVehicle(initial.id, initial);
    const upload = useUploadVehicleDocument(initial.id);
    const remove = useDeleteVehicleDocument(initial.id);
    const documents = vehicle.documents ?? [];
    const summary = summarizeVehicleDocuments(documents);

    return (
        <ResponsiveDialog open onOpenChange={(open) => !open && onClose()}>
            <ResponsiveDialogContent size="detail" className="max-h-[90dvh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex flex-wrap items-center gap-2">
                        <span className="font-mono">{vehicle.plate}</span>
                        <Badge variant={vehicle.isActive ? 'default' : 'outline'}>
                            {vehicle.isActive ? 'Activo' : 'Inactivo'}
                        </Badge>
                        {!vehicle.requiresExitWeighing && <Badge variant="outline">Sin pesaje de salida</Badge>}
                        {vehicleNeedsTare(vehicle) && <Badge variant="destructive">Falta tara</Badge>}
                    </DialogTitle>
                    <DialogDescription>
                        {[
                            vehicle.name,
                            vehicleTypeName !== '—' ? vehicleTypeName : null,
                            vehicle.codigoRunt ? `RUNT ${vehicle.codigoRunt}` : null,
                        ]
                            .filter(Boolean)
                            .join(' · ') ||
                            'Detalle del vehículo'}
                    </DialogDescription>
                </DialogHeader>

                <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                            Documentos del vehículo
                            {isFetching && (
                                <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-label="Actualizando" />
                            )}
                        </h3>
                        <Badge className={VEHICLE_DOCUMENT_STATUS_CLASS[summary.status]}>{summary.label}</Badge>
                    </div>

                    {error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(error as ApiError).message ?? 'No se pudo cargar el detalle del vehículo.'}
                            </AlertDescription>
                        </Alert>
                    )}

                    {documents.length > 0 ? (
                        <VehicleDocumentsList
                            documents={documents}
                            fileUrl={(type) => vehicleDocumentUrl(vehicle.id, type)}
                            onUpload={
                                canManageDocuments
                                    ? (type, input) => upload.mutateAsync({ type, ...input })
                                    : undefined
                            }
                            onDelete={canManageDocuments ? (type) => remove.mutateAsync(type) : undefined}
                        />
                    ) : (
                        !isFetching && (
                            <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                                No hay información de documentos para este vehículo.
                            </p>
                        )
                    )}

                    <p className="text-xs text-muted-foreground">
                        Los documentos son informativos: no bloquean la programación ni las rutas del vehículo.
                    </p>
                </div>
            </ResponsiveDialogContent>
        </ResponsiveDialog>
    );
}
