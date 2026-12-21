import { Suspense, lazy, useState } from 'react';
import type { DriverDisposal, DriverDisposalCell, DriverDisposalSite } from '@repo/shared';
import { CheckCircle2, Clock, Factory, Loader2, MapPin, PackageCheck, Recycle, Scale } from 'lucide-react';
import { cn } from '../../../../lib/utils';
import { Button } from '../../../../components/ui/button';
import { Skeleton } from '../../../../components/ui/skeleton';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '../../../../components/ui/alert-dialog';
import { formatTime, useConfirmDriverUnload } from '../lib/driver-portal';
import { useDriverTerms } from '../lib/driver-terms';
import { DisposalTripStatusBadge } from '../../../../components/disposal-trip-status-badge';

const DriverDisposalCellMap = lazy(() =>
    import('./DriverDisposalCellMap').then((m) => ({ default: m.DriverDisposalCellMap })),
);

type ActiveDisposal = Exclude<DriverDisposal, { status: 'NONE' }>;

function joinSiteNames(sites: DriverDisposalSite[]) {
    const names = sites.map((site) => site.name);
    if (names.length <= 1) return names[0] ?? '';
    return `${names.slice(0, -1).join(', ')} o ${names[names.length - 1]}`;
}

function headline(disposal: ActiveDisposal) {
    const site = disposal.sites[0]?.name;
    if (disposal.status === 'EN_PLANTA') {
        if (disposal.cells.length === 1) return `Dirígete a la celda ${disposal.cells[0].name}`;
        if (disposal.cells.length > 1) return `Descarga en ${disposal.cells.length} celdas`;
        return site ? `En planta: ${site}` : 'Vehículo en planta';
    }
    if (disposal.status === 'FINALIZADO') return site ? `Descarga finalizada en ${site}` : 'Descarga finalizada';
    return disposal.sites.length > 0
        ? `Dirígete a ${joinSiteNames(disposal.sites)}`
        : 'Dirígete al sitio de disposición final';
}

function detail(disposal: ActiveDisposal) {
    const plate = disposal.vehicle?.plate;
    if (disposal.status === 'EN_PLANTA') {
        const entry = disposal.trip?.entryAt ? ` a las ${formatTime(disposal.trip.entryAt)}` : '';
        if (disposal.trip?.unloadedAt) return `Ingreso a báscula registrado${entry}.`;
        if (disposal.trip && !disposal.trip.unloadConfirmationRequired && disposal.trip.requiresExitWeighing) {
            return `Ingreso a báscula registrado${entry}. Descarga y pasa por la báscula de salida; no necesitas confirmar la descarga.`;
        }
        if (disposal.trip && !disposal.trip.requiresExitWeighing) {
            return `Ingreso a báscula registrado${entry}. Descarga y confirma la descarga; este vehículo no requiere pesaje de salida.`;
        }
        return `Ingreso a báscula registrado${entry}. Descarga y pasa por la báscula de salida.`;
    }
    if (disposal.status === 'FINALIZADO') {
        if (disposal.trip && !disposal.trip.requiresExitWeighing && !disposal.trip.unloadConfirmationRequired) {
            return 'Pesaje registrado en báscula. Tus servicios de hoy quedaron completados.';
        }
        if (disposal.trip && !disposal.trip.requiresExitWeighing) {
            const unload = disposal.trip.unloadedAt ? ` a las ${formatTime(disposal.trip.unloadedAt)}` : '';
            return `Descarga confirmada${unload}. Tus servicios de hoy quedaron completados.`;
        }
        const exit = disposal.trip?.exitAt ? ` a las ${formatTime(disposal.trip.exitAt)}` : '';
        return `Salida de báscula registrada${exit}. Tus servicios de hoy quedaron completados.`;
    }
    const services =
        disposal.pendingServiceCount === 1
            ? '1 servicio pendiente de ingreso'
            : `${disposal.pendingServiceCount} servicios pendientes de ingreso`;
    const vehicle = plate ? `Presenta el vehículo ${plate} en la báscula de entrada` : 'Preséntate en la báscula de entrada';
    const noSite = disposal.sites.length === 0 ? ' No tienes un sitio asignado; consulta con tu coordinación.' : '';
    return `${vehicle}: ${services}.${noSite}`;
}

function hasCoordinates(cell: DriverDisposalCell) {
    return cell.lat !== null && cell.lng !== null;
}

function DisposalCellList({ cells }: { cells: DriverDisposalCell[] }) {
    const terms = useDriverTerms();
    return (
        <div className="flex flex-col gap-3 border-t border-border pt-3">
            <ul className="flex flex-col gap-3">
                {cells.map((cell) => (
                    <li key={cell.id} className="flex flex-col gap-1">
                        <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                            <Factory className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                            {cell.name}
                        </span>
                        {cell.address && (
                            <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                                {cell.address}
                            </span>
                        )}
                        {cell.schedule && (
                            <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                                {cell.schedule}
                            </span>
                        )}
                        {cell.wasteTypes.length > 0 && (
                            <span className="flex items-start gap-1 text-xs text-muted-foreground">
                                <Recycle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                                <span>
                                    {terms.wasteEnabled ? 'Residuos' : 'Productos'}:{' '}
                                    <span className="font-medium text-foreground">
                                        {cell.wasteTypes.map((type) => type.name).join(', ')}
                                    </span>
                                </span>
                            </span>
                        )}
                        {!hasCoordinates(cell) && <span className="text-xs text-muted-foreground">Sin coordenadas.</span>}
                    </li>
                ))}
            </ul>
            {cells.some(hasCoordinates) && (
                <Suspense fallback={<Skeleton className="h-56 w-full rounded-md" />}>
                    <DriverDisposalCellMap cells={cells} />
                </Suspense>
            )}
        </div>
    );
}

function UnloadConfirmation({
    tripId,
    unloadedAt,
    requiresExitWeighing,
    optional,
}: {
    tripId: string;
    unloadedAt: string | null;
    requiresExitWeighing: boolean;
    optional: boolean;
}) {
    const terms = useDriverTerms();
    const nextStep = requiresExitWeighing ? 'Pasa por la báscula de salida.' : 'Este vehículo no requiere pesaje de salida.';
    const [confirming, setConfirming] = useState(false);
    const confirm = useConfirmDriverUnload();

    if (unloadedAt) {
        return (
            <p className="flex items-start gap-2 rounded-lg border border-green-300 bg-green-50 px-3 py-2.5 text-sm text-green-800 dark:border-green-900 dark:bg-green-950/60 dark:text-green-300">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                Descarga confirmada a las {formatTime(unloadedAt)}. {nextStep}
            </p>
        );
    }

    return (
        <>
            {optional && (
                <p className="text-xs text-muted-foreground">
                    Las celdas de este viaje no exigen confirmar la descarga. Puedes confirmarla si quieres dejar
                    registro.
                </p>
            )}
            <Button
                type="button"
                variant={optional ? 'outline' : 'default'}
                className="h-11 w-full sm:w-fit"
                disabled={confirm.isBusy}
                onClick={() => setConfirming(true)}
            >
                {confirm.isBusy ? (
                    <Loader2 className="animate-spin" aria-hidden="true" />
                ) : (
                    <PackageCheck aria-hidden="true" />
                )}
                {confirm.isBusy
                    ? 'Confirmando…'
                    : optional
                      ? 'Confirmar descarga (opcional)'
                      : 'Confirmar descarga en celda'}
            </Button>
            <AlertDialog open={confirming} onOpenChange={(open) => !open && setConfirming(false)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Confirmas la descarga?</AlertDialogTitle>
                        <AlertDialogDescription>
                            {terms.wasteEnabled
                                ? '¿Ya descargaste todo el residuo en las celdas indicadas?'
                                : '¿Ya descargaste todo el producto en las celdas indicadas?'}{' '}
                            {requiresExitWeighing
                                ? 'Después de confirmar, pasa por la báscula de salida.'
                                : 'Con la confirmación se cierra el pesaje de este viaje.'}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction onClick={() => void confirm.confirm(tripId)}>Sí, confirmar</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}

const ICON = {
    GO_TO_DISPOSAL: Factory,
    EN_PLANTA: Scale,
    FINALIZADO: CheckCircle2,
} as const;

export function DriverDisposalBanner({ disposal }: { disposal: ActiveDisposal }) {
    const Icon = ICON[disposal.status];
    const going = disposal.status === 'GO_TO_DISPOSAL';
    return (
        <section
            aria-labelledby="disposal-title"
            aria-live="polite"
            className={cn(
                'flex flex-col gap-3 rounded-xl border p-4',
                going ? 'border-primary/30 bg-primary/5' : 'border-border bg-card',
            )}
        >
            <div className="flex items-start gap-3">
                <span
                    className={cn(
                        'flex size-10 shrink-0 items-center justify-center rounded-lg',
                        going ? 'bg-primary text-primary-foreground' : 'bg-foreground text-background',
                    )}
                >
                    <Icon className="size-5" aria-hidden="true" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 id="disposal-title" className="text-base font-semibold text-foreground">
                            {headline(disposal)}
                        </h2>
                        {disposal.trip && <DisposalTripStatusBadge status={disposal.trip.status} />}
                    </div>
                    <p className="text-sm text-muted-foreground">{detail(disposal)}</p>
                    {disposal.vehicle && (
                        <p className="text-xs text-muted-foreground">
                            Placa <span className="font-mono font-medium text-foreground">{disposal.vehicle.plate}</span>
                            {disposal.trip && ` · Viaje ${disposal.trip.tripNumber}`}
                        </p>
                    )}
                </div>
            </div>

            {disposal.status === 'EN_PLANTA' && disposal.cells.length > 0 && (
                <DisposalCellList cells={disposal.cells} />
            )}

            {disposal.status === 'EN_PLANTA' && disposal.trip && (
                <UnloadConfirmation
                    tripId={disposal.trip.id}
                    unloadedAt={disposal.trip.unloadedAt}
                    requiresExitWeighing={disposal.trip.requiresExitWeighing}
                    optional={!disposal.trip.unloadConfirmationRequired}
                />
            )}

            {going && disposal.sites.length > 0 && (
                <ul className="flex flex-col gap-2 border-t border-primary/20 pt-3">
                    {disposal.sites.map((site) => (
                        <li key={site.id} className="flex flex-col gap-0.5">
                            <span className="text-sm font-medium text-foreground">{site.name}</span>
                            {site.address && (
                                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                    <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                                    {site.address}
                                </span>
                            )}
                            {site.schedule && (
                                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                    <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                                    {site.schedule}
                                </span>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
