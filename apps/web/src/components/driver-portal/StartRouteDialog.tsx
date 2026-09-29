import { useState } from 'react';
import type { DriverRouteDetail } from '@repo/shared';
import { DEPARTURE_CHECKLIST_KEYS, DEPARTURE_CHECKLIST_LABELS } from '@repo/shared';
import { CheckCircle2, Loader2, MapPin, UsersRound } from 'lucide-react';
import { getCurrentPositionOnce, initials, useStartDriverRoute } from '../../lib/driver-portal';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { Checkbox } from '../ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';

type ChecklistKey = (typeof DEPARTURE_CHECKLIST_KEYS)[number];

const EMPTY_CHECKLIST = Object.fromEntries(DEPARTURE_CHECKLIST_KEYS.map((key) => [key, false])) as Record<
    ChecklistKey,
    boolean
>;

const CHECKED_ROW = 'border-green-300 bg-green-50 dark:border-green-900 dark:bg-green-950/60';
const CHECKED_BOX = 'data-checked:border-green-600 data-checked:bg-green-600 dark:data-checked:bg-green-600';

export function StartRouteDialog({
    route,
    open,
    onOpenChange,
}: {
    route: DriverRouteDetail;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-[40rem]">
                {open && <StartRouteForm route={route} onDone={() => onOpenChange(false)} />}
            </DialogContent>
        </Dialog>
    );
}

function StartRouteForm({ route, onDone }: { route: DriverRouteDetail; onDone: () => void }) {
    const [crewConfirmed, setCrewConfirmed] = useState(false);
    const [checklist, setChecklist] = useState(EMPTY_CHECKLIST);
    const [locating, setLocating] = useState(false);
    const start = useStartDriverRoute(route.id);

    const allChecked = DEPARTURE_CHECKLIST_KEYS.every((key) => checklist[key]);
    const ready = crewConfirmed && allChecked;
    const busy = locating || start.isPending;

    async function handleStart() {
        if (!ready || busy) return;
        setLocating(true);
        const position = await getCurrentPositionOnce();
        setLocating(false);
        start.mutate(
            {
                crewConfirmed: true,
                checklist: { documents: true, maintenance: true, fuel: true, safetyKit: true },
                ...(position ? { lat: position.lat, lng: position.lng } : {}),
            },
            { onSuccess: onDone },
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
                <ul className="flex flex-col gap-2">
                    {DEPARTURE_CHECKLIST_KEYS.map((key) => {
                        const checked = checklist[key];
                        return (
                            <li key={key}>
                                <label
                                    className={cn(
                                        'flex cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-3 transition-colors',
                                        checked && CHECKED_ROW,
                                    )}
                                >
                                    <Checkbox
                                        checked={checked}
                                        onCheckedChange={(value) =>
                                            setChecklist((current) => ({ ...current, [key]: value === true }))
                                        }
                                        className={CHECKED_BOX}
                                    />
                                    <span
                                        className={cn(
                                            'text-sm text-foreground transition-colors',
                                            checked && 'text-green-800 line-through decoration-green-700/60 dark:text-green-300',
                                        )}
                                    >
                                        {DEPARTURE_CHECKLIST_LABELS[key]}
                                    </span>
                                </label>
                            </li>
                        );
                    })}
                </ul>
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
                    {locating ? 'Obteniendo ubicación…' : start.isPending ? 'Iniciando…' : 'Iniciar ruta fija'}
                </Button>
            </DialogFooter>
        </>
    );
}
