import { useState } from 'react';
import { VEHICLE_TECHNICAL_SHEET_LABELS, type VehicleTechnicalSheetView } from '@repo/shared';
import { AlertCircle, FileText, Loader2, Pencil, ScanText, Sparkles } from 'lucide-react';
import type { ApiError } from '@/lib/api-client';
import { VEHICLE_TECHNICAL_SHEET_GROUPS } from '@/features/tms/fleet/lib/vehicle-technical-sheet';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useVehicleTechnicalSheet, vehicleTechnicalSheetCardUrl } from '../api/hooks';
import { VehicleTechnicalSheetForm } from './VehicleTechnicalSheetForm';

const ACTION_BUTTON_CLASS = 'w-full sm:w-auto sm:min-w-32';

const DATE_FORMATTER = new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
});

function formatValue(value: string | number, isDate: boolean): string {
    if (isDate && typeof value === 'string') return DATE_FORMATTER.format(new Date(`${value}T00:00:00Z`));
    return String(value);
}

function SheetReadView({ sheet }: { sheet: VehicleTechnicalSheetView }) {
    return (
        <div className="flex flex-col gap-5">
            {VEHICLE_TECHNICAL_SHEET_GROUPS.map((group) => {
                const filled = group.fields.filter((field) => sheet[field] !== null && sheet[field] !== '');
                if (filled.length === 0) return null;
                return (
                    <div key={group.id} className="flex flex-col gap-2">
                        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            {group.title}
                        </h4>
                        <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                            {filled.map((field) => (
                                <div key={field} className="flex min-w-0 flex-col">
                                    <dt className="text-xs text-muted-foreground">
                                        {VEHICLE_TECHNICAL_SHEET_LABELS[field]}
                                    </dt>
                                    <dd className="break-words text-sm font-medium">
                                        {formatValue(
                                            sheet[field] as string | number,
                                            field === 'registrationDate' || field === 'issueDate',
                                        )}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                );
            })}
        </div>
    );
}

export function VehicleTechnicalSheetSection({
    vehicleId,
    vehiclePlate,
    canEdit,
}: {
    vehicleId: string;
    vehiclePlate: string;
    canEdit: boolean;
}) {
    const { data: sheet, error, isLoading, isFetching } = useVehicleTechnicalSheet(vehicleId);
    const [editing, setEditing] = useState(false);

    if (isLoading) {
        return (
            <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                Cargando hoja de vida…
            </div>
        );
    }

    if (editing) {
        return (
            <VehicleTechnicalSheetForm
                vehicleId={vehicleId}
                vehiclePlate={vehiclePlate}
                sheet={sheet ?? null}
                onDone={() => setEditing(false)}
            />
        );
    }

    return (
        <div className="flex flex-col gap-4">
            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudo cargar la hoja de vida.'}
                    </AlertDescription>
                </Alert>
            )}

            {sheet ? (
                <>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="flex items-center gap-2 text-sm text-muted-foreground">
                            Ficha técnica de la tarjeta de propiedad
                            {isFetching && <Loader2 className="size-3.5 animate-spin" aria-label="Actualizando" />}
                            {sheet.extractedByOcr && (
                                <Badge variant="outline" className="gap-1 font-normal">
                                    <Sparkles className="size-3" />
                                    Leída con IA
                                </Badge>
                            )}
                        </p>
                        <div className="flex flex-col gap-2 sm:flex-row">
                            {sheet.card && (
                                <Button asChild variant="outline" className={ACTION_BUTTON_CLASS}>
                                    <a href={vehicleTechnicalSheetCardUrl(vehicleId)} target="_blank" rel="noreferrer">
                                        <FileText />
                                        Ver tarjeta
                                    </a>
                                </Button>
                            )}
                            {canEdit && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    className={ACTION_BUTTON_CLASS}
                                    onClick={() => setEditing(true)}
                                >
                                    <Pencil />
                                    Editar
                                </Button>
                            )}
                        </div>
                    </div>
                    <SheetReadView sheet={sheet} />
                </>
            ) : (
                !error && (
                    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-4 py-8 text-center">
                        <ScanText className="size-6 text-muted-foreground" />
                        <p className="text-sm text-muted-foreground">
                            Este vehículo aún no tiene la ficha técnica de la tarjeta de propiedad.
                        </p>
                        {canEdit && (
                            <Button type="button" className={ACTION_BUTTON_CLASS} onClick={() => setEditing(true)}>
                                <ScanText />
                                Escanear tarjeta
                            </Button>
                        )}
                    </div>
                )
            )}
        </div>
    );
}
