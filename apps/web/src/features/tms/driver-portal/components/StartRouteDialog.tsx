import { useState } from 'react';
import type { DriverAppChecklistItem, DriverRouteDetail } from '@repo/shared';
import { CheckCircle2, Loader2, MapPin, UsersRound } from 'lucide-react';
import { formatTime, initials, useStartDriverRoute } from '../lib/driver-portal';
import { useDriverChecklist } from '../lib/driver-terms';
import { cn } from '../../../../lib/utils';
import { Button } from '../../../../components/ui/button';
import { Checkbox } from '../../../../components/ui/checkbox';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { DepartureChecklist } from './DepartureChecklist';
import {
    CHECKED_BOX_CLASS as CHECKED_BOX,
    CHECKED_ROW_CLASS as CHECKED_ROW,
    emptyDepartureChecklist,
    fullDepartureChecklist,
    isDepartureChecklistComplete,
} from '../lib/departure-checklist';

export function StartRouteDialog({
    route,
    open,
    onOpenChange,
}: {
    route: DriverRouteDetail;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const items = useDriverChecklist();
    const itemsKey = items.map((item) => `${item.key}:${item.label}`).join('|');
    return (
        <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
            <ResponsiveDialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-[40rem]">
                {open && (
                    <StartRouteForm key={itemsKey} route={route} items={items} onDone={() => onOpenChange(false)} />
                )}
            </ResponsiveDialogContent>
        </ResponsiveDialog>
    );
}

function StartRouteForm({
    route,
    items,
    onDone,
}: {
    route: DriverRouteDetail;
    items: readonly DriverAppChecklistItem[];
    onDone: () => void;
}) {
    const [crewConfirmed, setCrewConfirmed] = useState(false);
    const vehicleDeparture = route.vehicleDeparture;
    const [checklist, setChecklist] = useState(() =>
        vehicleDeparture ? fullDepartureChecklist(items) : emptyDepartureChecklist(items),
    );
    const start = useStartDriverRoute(route);

    const ready = crewConfirmed && (!!vehicleDeparture || isDepartureChecklistComplete(checklist, items));
    const busy = start.isBusy;

    function handleStart() {
        if (!ready || busy) return;
        void start.start(
            {
                crewConfirmed: true,
                ...(vehicleDeparture ? {} : { checklist: { ...checklist } }),
            },
            onDone,
        );
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>Iniciar ruta fija</DialogTitle>
                <DialogDescription>
                    Confirma la tripulación y revisa el vehículo antes de salir hacia {route.name ?? 'la ruta'}.
                </DialogDescription>
            </DialogHeader>

            <section aria-labelledby="start-route-crew" className="flex flex-col gap-3">
                <h3 id="start-route-crew" className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <UsersRound className="size-4 text-muted-foreground" aria-hidden="true" />
                    Tripulación asignada
                </h3>
                {route.crew.length > 0 ? (
                    <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
                        {route.crew.map((member) => (
                            <li key={member.id} className="flex items-center gap-3 px-3 py-2.5">
                                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">
                                    {initials(member.name)}
                                </span>
                                <div className="flex min-w-0 flex-col">
                                    <span className="truncate text-sm font-medium text-foreground">{member.name}</span>
                                    <span className="truncate text-xs text-muted-foreground">
                                        {member.role ?? 'Tripulante'}
                                    </span>
                                </div>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="rounded-lg border border-dashed border-border px-3 py-2.5 text-sm text-muted-foreground">
                        Esta ruta no tiene tripulación registrada. Si viajas acompañado, informa a tu coordinación.
                    </p>
                )}
                <label
                    className={cn(
                        'flex cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-3 transition-colors',
                        crewConfirmed && CHECKED_ROW,
                    )}
                >
                    <Checkbox
                        checked={crewConfirmed}
                        onCheckedChange={(value) => setCrewConfirmed(value === true)}
                        className={CHECKED_BOX}
                    />
                    <span
                        className={cn(
                            'text-sm font-medium text-foreground',
                            crewConfirmed && 'text-green-800 dark:text-green-300',
                        )}
                    >
                        Confirmo la tripulación asignada
                    </span>
                </label>
            </section>

            <section aria-labelledby="start-route-checklist" className="flex flex-col gap-3">
                <h3 id="start-route-checklist" className="text-sm font-semibold text-foreground">
                    Revisión antes de salir
                </h3>
                {vehicleDeparture && (
                    <p className="text-xs text-muted-foreground">
                        Revisión hecha a las {formatTime(vehicleDeparture.departedAt)}
                        {vehicleDeparture.source === 'VEHICULO' ? ' en Mi vehículo' : ''}.
                    </p>
                )}
                <DepartureChecklist
                    items={items}
                    value={checklist}
                    onChange={setChecklist}
                    disabled={!!vehicleDeparture}
                />
            </section>

            <p className="flex items-start gap-2 text-xs text-muted-foreground">
                <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                Registraremos tu ubicación al iniciar. Si no está disponible, la ruta se inicia igual.
            </p>

            <DialogFooter>
                <Button type="button" variant="ghost" onClick={onDone} disabled={busy}>
                    Cancelar
                </Button>
                <Button
                    type="button"
                    className="h-11 sm:h-9"
                    disabled={!ready || busy}
                    aria-disabled={!ready || busy}
                    onClick={handleStart}
                >
                    {busy ? (
                        <Loader2 className="animate-spin" aria-hidden="true" />
                    ) : (
                        <CheckCircle2 aria-hidden="true" />
                    )}
                    {start.preparing ? 'Obteniendo ubicación…' : busy ? 'Iniciando…' : 'Iniciar ruta fija'}
                </Button>
            </DialogFooter>
        </>
    );
}
