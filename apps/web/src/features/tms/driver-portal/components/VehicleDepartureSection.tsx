import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { DriverAppChecklistItem, DriverVehicleDepartureStatus } from '@repo/shared';
import { AlertCircle, CheckCircle2, Loader2, Truck } from 'lucide-react';
import {
    driverVehicleDeparturesQueryOptions,
    formatTime,
    useRegisterVehicleDeparture,
} from '../lib/driver-portal';
import { useDriverChecklist } from '../lib/driver-terms';
import {
    emptyDepartureChecklist,
    isDepartureChecklistComplete,
    type DepartureChecklistValue,
} from '../lib/departure-checklist';
import type { ApiError } from '../../../../lib/api-client';
import { cn } from '../../../../lib/utils';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { Skeleton } from '../../../../components/ui/skeleton';
import { DepartureChecklist } from './DepartureChecklist';

export function VehicleDepartureSection() {
    const { data: statuses, isPending, error } = useQuery(driverVehicleDeparturesQueryOptions());
    const items = useDriverChecklist();
    const itemsKey = items.map((item) => `${item.key}:${item.label}`).join('|');

    return (
        <section aria-labelledby="vehicle-departure-title" className="flex flex-col gap-3">
            <h2 id="vehicle-departure-title" className="text-sm font-semibold text-foreground">
                Salida de hoy
            </h2>

            {error && !statuses && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudo cargar la salida de hoy.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && <Skeleton className="h-56 w-full rounded-xl" />}

            {statuses && statuses.length === 0 && (
                <p className="rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
                    No tienes servicios hoy. La salida se registra el día que tengas servicios.
                </p>
            )}

            {statuses?.map((status) => (
                <VehicleDepartureCard key={`${status.vehicleId}:${itemsKey}`} status={status} items={items} />
            ))}
        </section>
    );
}

function VehicleDepartureCard({
    status,
    items,
}: {
    status: DriverVehicleDepartureStatus;
    items: readonly DriverAppChecklistItem[];
}) {
    const [checklist, setChecklist] = useState<DepartureChecklistValue>(() => emptyDepartureChecklist(items));
    const register = useRegisterVehicleDeparture();
    const departure = status.departure;
    const complete = isDepartureChecklistComplete(checklist, items);

    return (
        <article className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                    <Truck className="size-4.5" aria-hidden="true" />
                </span>
                <div className="flex min-w-0 flex-col">
                    <span className="font-mono text-sm font-semibold tracking-wide text-foreground">{status.plate}</span>
                    {status.name && <span className="truncate text-xs text-muted-foreground">{status.name}</span>}
                </div>
            </div>

            {departure ? (
                <>
                    <p className="flex items-start gap-2 rounded-lg border border-green-300 bg-green-50 px-3 py-2.5 text-sm text-green-800 dark:border-green-900 dark:bg-green-950/60 dark:text-green-300">
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                        Salida registrada a las {formatTime(departure.departedAt)}
                        {departure.source === 'RUTA_FIJA' ? ' desde ruta fija' : ''}.
                    </p>
                    <DepartureChecklist items={items} value={departure.checklist} disabled />
                </>
            ) : (
                <>
                    <DepartureChecklist items={items} value={checklist} onChange={setChecklist} disabled={register.isBusy} />
                    <Button
                        type="button"
                        className={cn('h-11 w-full sm:w-fit', !complete && 'opacity-50')}
                        aria-disabled={!complete || register.isBusy}
                        disabled={register.isBusy}
                        onClick={() => {
                            if (!complete) return;
                            void register.register(status, checklist);
                        }}
                    >
                        {register.isBusy ? (
                            <Loader2 className="animate-spin" aria-hidden="true" />
                        ) : (
                            <CheckCircle2 aria-hidden="true" />
                        )}
                        {register.isBusy ? 'Registrando…' : 'Confirmar y salir a ruta'}
                    </Button>
                </>
            )}
        </article>
    );
}
