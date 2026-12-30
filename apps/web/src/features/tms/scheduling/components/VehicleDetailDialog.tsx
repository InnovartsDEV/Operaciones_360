import { statusBadgeClass, TONE_BADGE_CLASS } from '@/lib/tone-colors';
import { vehicleLabel } from '@repo/shared';
import { vehicleNeedsTare, type Vehicle, type VehicleDocumentStatus } from '@repo/shared';
import { AlertCircle, FileText, IdCard, Loader2 } from 'lucide-react';
import type { ApiError } from '@/lib/api-client';
import { useHasModule } from '@/lib/permissions';
import { summarizeVehicleDocuments, VEHICLE_DOCUMENT_STATUS_CLASS } from '@/features/tms/fleet/lib/vehicle-documents';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { VehicleDocumentsList } from '@/features/tms/fleet/components/vehicle/VehicleDocumentsList';
import { useDeleteVehicleDocument, useUploadVehicleDocument, useVehicle, vehicleDocumentUrl } from '../api/hooks';
import { VehicleTechnicalSheetSection } from './VehicleTechnicalSheetSection';

const VEHICLE_DOCUMENT_DOT_CLASS: Record<VehicleDocumentStatus, string> = {
    VIGENTE: 'bg-green-500',
    POR_VENCER: 'bg-amber-500',
    VENCIDO: 'bg-red-500',
    SIN_DOCUMENTO: 'bg-muted-foreground/40',
};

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
    const weighingEnabled = useHasModule('WEIGHING');
    const documents = vehicle.documents ?? [];
    const summary = summarizeVehicleDocuments(documents);
    const isCompanyVehicle = vehicle.clientId === null;
    const documentsPanel = (
        <VehicleDocumentsPanel
            vehicleId={vehicle.id}
            documents={documents}
            summary={summary}
            isFetching={isFetching}
            error={error}
            canManageDocuments={canManageDocuments}
        />
    );

    return (
        <ResponsiveDialog open onOpenChange={(open) => !open && onClose()}>
            <ResponsiveDialogContent size="detail" className="max-h-[90dvh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex flex-wrap items-center gap-2">
                        <span className="font-mono">{vehicleLabel(vehicle)}</span>
                        <Badge variant="outline" className={statusBadgeClass(vehicle.isActive)}>
                            {vehicle.isActive ? 'Activo' : 'Inactivo'}
                        </Badge>
                        {weighingEnabled && !vehicle.requiresExitWeighing && (
                            <Badge variant="outline" className={TONE_BADGE_CLASS.zinc}>
                                Sin pesaje de salida
                            </Badge>
                        )}
                        {weighingEnabled && vehicle.kind === 'VEHICLE' && vehicleNeedsTare(vehicle) && (
                            <Badge variant="outline" className={TONE_BADGE_CLASS.red}>
                                Falta tara
                            </Badge>
                        )}
                    </DialogTitle>
                    <DialogDescription>
                        {[
                            vehicle.name,
                            vehicleTypeName !== '—' ? vehicleTypeName : null,
                            vehicle.codigoRunt ? `RUNT ${vehicle.codigoRunt}` : null,
                        ]
                            .filter(Boolean)
                            .join(' · ') || 'Detalle del vehículo'}
                    </DialogDescription>
                </DialogHeader>

                {isCompanyVehicle ? (
                    <Tabs defaultValue="documents" className="gap-4">
                        <TabsList className="w-full sm:w-fit">
                            <TabsTrigger value="documents" className="px-3">
                                <FileText />
                                Documentos
                                <span
                                    className={cn('size-2 rounded-full', VEHICLE_DOCUMENT_DOT_CLASS[summary.status])}
                                    aria-hidden
                                />
                            </TabsTrigger>
                            <TabsTrigger value="technical-sheet" className="px-3">
                                <IdCard />
                                Hoja de vida
                            </TabsTrigger>
                        </TabsList>
                        <TabsContent value="documents">{documentsPanel}</TabsContent>
                        <TabsContent value="technical-sheet">
                            <VehicleTechnicalSheetSection
                                vehicleId={vehicle.id}
                                vehiclePlate={vehicleLabel(vehicle)}
                                canEdit={canManageDocuments}
                            />
                        </TabsContent>
                    </Tabs>
                ) : (
                    documentsPanel
                )}
            </ResponsiveDialogContent>
        </ResponsiveDialog>
    );
}

function VehicleDocumentsPanel({
    vehicleId,
    documents,
    summary,
    isFetching,
    error,
    canManageDocuments,
}: {
    vehicleId: string;
    documents: Vehicle['documents'];
    summary: ReturnType<typeof summarizeVehicleDocuments>;
    isFetching: boolean;
    error: unknown;
    canManageDocuments: boolean;
}) {
    const upload = useUploadVehicleDocument(vehicleId);
    const remove = useDeleteVehicleDocument(vehicleId);
    return (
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

            {error !== null && error !== undefined && (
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
                    fileUrl={(type) => vehicleDocumentUrl(vehicleId, type)}
                    onUpload={canManageDocuments ? (type, input) => upload.mutateAsync({ type, ...input }) : undefined}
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
    );
}
