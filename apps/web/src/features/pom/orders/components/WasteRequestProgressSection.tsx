import { useState } from 'react';
import { isOrderInProgress, type WasteRequest, type WasteRequestProgress } from '@repo/shared';
import { AlertTriangle, CheckCircle2, Lock, Scale } from 'lucide-react';
import { formatDateOnly } from '../../../../lib/date-only';
import { useBusinessTerms } from '../../../../lib/business-terms';
import { formatWeightKg } from '../../../../lib/weighing';
import { useTicketNumberFormatter } from '../../../../lib/ticket-number';
import { shouldShowWasteRequestProgress } from '../lib/waste-request-progress';
import { cn } from '../../../../lib/utils';
import { WasteRequestCloseForm } from './WasteRequestCloseForm';
import { ResponsiveDialog, ResponsiveDialogContent } from '../../../../components/responsive-dialog';
import { Alert, AlertDescription, AlertTitle } from '../../../../components/ui/alert';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';

const percentFormatter = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });

function progressColor(percent: number): string {
    if (percent < 30) return 'bg-red-500';
    if (percent < 70) return 'bg-orange-500';
    return 'bg-emerald-500';
}

export function WasteRequestProgressBar({
    progress,
    className,
}: {
    progress: WasteRequestProgress;
    className?: string;
}) {
    const percent = progress.percent ?? 0;
    const filled = Math.min(100, Math.max(0, percent));
    const threshold = Math.max(0, 100 - progress.tolerancePercent);
    return (
        <div
            role="progressbar"
            aria-label="Avance en kg"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(filled)}
            className={cn('relative h-2.5 w-full overflow-hidden rounded-full bg-muted', className)}
        >
            <div
                className={cn(
                    'h-full rounded-full transition-[width,background-color] duration-500',
                    progressColor(percent),
                )}
                style={{ width: `${filled}%` }}
            />
            {progress.requestedKg !== null && progress.tolerancePercent > 0 && (
                <span
                    aria-hidden="true"
                    className="absolute inset-y-0 w-0.5 bg-foreground/40"
                    style={{ left: `${threshold}%` }}
                />
            )}
        </div>
    );
}

export function WasteRequestProgressSection({
    wasteRequest,
    canClose,
}: {
    wasteRequest: WasteRequest;
    canClose: boolean;
}) {
    const terms = useBusinessTerms();
    const [closing, setClosing] = useState(false);
    const formatTicket = useTicketNumberFormatter();
    const progress = wasteRequest.progress;
    if (!progress || !shouldShowWasteRequestProgress(wasteRequest)) return null;

    const inProgress = isOrderInProgress(wasteRequest);
    const known = progress.requestedKg !== null;
    const shortfallWithoutVehicles =
        inProgress && wasteRequest.pendienteDeProgramacion && progress.deliveredKg > 0 && known && !progress.closeSuggested;
    const itemsWithKg = progress.items.filter((item) => item.requestedKg !== null || item.deliveredKg > 0);

    return (
        <section className="flex flex-col gap-4 rounded-lg border border-border bg-muted/30 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <div className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <Scale className="size-3.5" />
                    </div>
                    <h3 className="text-sm font-semibold text-foreground">Avance en kg</h3>
                </div>
                {canClose && inProgress && (
                    <Button size="sm" variant="outline" onClick={() => setClosing(true)}>
                        <Lock />
                        Cerrar solicitud
                    </Button>
                )}
            </div>

            {inProgress && progress.closeSuggested && (
                <Alert>
                    <CheckCircle2 />
                    <AlertTitle>Ya se llevó lo solicitado</AlertTitle>
                    <AlertDescription>
                        Llegó al {percentFormatter.format(progress.percent ?? 0)} % con tolerancia de{' '}
                        {percentFormatter.format(progress.tolerancePercent)} %. Revisa y cierra la solicitud.
                    </AlertDescription>
                </Alert>
            )}
            {(progress.overageKg ?? 0) > 0 && (
                <Alert>
                    <AlertTriangle />
                    <AlertTitle>Excedente de {formatWeightKg(progress.overageKg ?? 0)}</AlertTitle>
                    <AlertDescription>Se pesó más de lo solicitado. No cambia el valor cotizado.</AlertDescription>
                </Alert>
            )}
            {shortfallWithoutVehicles && (
                <Alert variant="destructive">
                    <AlertTriangle />
                    <AlertTitle>Faltan {formatWeightKg(progress.shortfallKg ?? 0)} y no hay vehículos pendientes</AlertTitle>
                    <AlertDescription>Programa otro vehículo o cierra la solicitud con motivo.</AlertDescription>
                </Alert>
            )}

            <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium text-foreground tabular-nums">
                        {formatWeightKg(progress.deliveredKg)}
                        <span className="font-normal text-muted-foreground">
                            {' '}
                            de {known ? formatWeightKg(progress.requestedKg ?? 0) : 'cantidad sin kg'}
                        </span>
                    </span>
                    {progress.percent !== null && (
                        <span className="text-muted-foreground tabular-nums">
                            {percentFormatter.format(progress.percent)} %
                            {(progress.overageKg ?? 0) > 0 && ` · +${formatWeightKg(progress.overageKg ?? 0)}`}
                        </span>
                    )}
                </div>
                {known && <WasteRequestProgressBar progress={progress} />}
                <p className="text-xs text-muted-foreground">
                    {known
                        ? (progress.shortfallKg ?? 0) > 0
                            ? `Faltan ${formatWeightKg(progress.shortfallKg ?? 0)}. La marca indica la tolerancia para sugerir el cierre (${percentFormatter.format(progress.tolerancePercent)} %).`
                            : 'Se completó la cantidad solicitada.'
                        : `Algún ${terms.item} se pidió en una unidad sin conversión a kg: no se calcula el porcentaje. Cierra la solicitud cuando corresponda.`}
                </p>
            </div>

            {itemsWithKg.length > 0 && (
                <div className="flex flex-col gap-1">
                    <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Por {terms.item}</h4>
                    <ul className="flex flex-col divide-y divide-border text-sm">
                        {itemsWithKg.map((item) => (
                            <li key={item.itemId} className="flex items-baseline justify-between gap-3 py-1.5">
                                <span className="text-foreground">{item.wasteTypeName ?? terms.itemTitle}</span>
                                <span className="text-right tabular-nums text-muted-foreground">
                                    <span className="font-medium text-foreground">{formatWeightKg(item.deliveredKg)}</span>
                                    {item.requestedKg !== null ? ` / ${formatWeightKg(item.requestedKg)}` : ''}
                                </span>
                            </li>
                        ))}
                        {progress.otherKg > 0 && (
                            <li className="flex items-baseline justify-between gap-3 py-1.5">
                                <span className="text-foreground">Otros {terms.items}</span>
                                <span className="font-medium tabular-nums text-foreground">
                                    {formatWeightKg(progress.otherKg)}
                                </span>
                            </li>
                        )}
                    </ul>
                </div>
            )}

            {progress.trips.length > 0 && (
                <div className="flex flex-col gap-1">
                    <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Por pesaje</h4>
                    <ul className="flex flex-col divide-y divide-border text-sm">
                        {progress.trips.map((trip) => (
                            <li key={trip.tripId} className="flex items-baseline justify-between gap-3 py-1.5">
                                <span className="text-foreground">
                                    {trip.ticketNumber !== null ? `Tiquete N.º ${formatTicket(trip.ticketNumber)}` : 'Sin tiquete'}
                                    <span className="text-muted-foreground">
                                        {' '}
                                        · <span className="font-mono">{trip.plate}</span> ·{' '}
                                        {formatDateOnly(trip.serviceDate)}
                                    </span>
                                </span>
                                <span className="font-medium tabular-nums text-foreground">
                                    {formatWeightKg(trip.allocatedKg)}
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            <ResponsiveDialog open={closing} onOpenChange={setClosing}>
                <ResponsiveDialogContent>
                    {closing && <WasteRequestCloseForm wasteRequest={wasteRequest} onDone={() => setClosing(false)} />}
                </ResponsiveDialogContent>
            </ResponsiveDialog>
        </section>
    );
}

export function WasteRequestProgressInline({ wasteRequest }: { wasteRequest: WasteRequest }) {
    const progress = wasteRequest.progress;
    if (!progress || !shouldShowWasteRequestProgress(wasteRequest) || progress.deliveredKg <= 0) return null;
    const label =
        progress.percent !== null
            ? `${percentFormatter.format(progress.percent)} % llevado${(progress.overageKg ?? 0) > 0 ? ` · +${formatWeightKg(progress.overageKg ?? 0)}` : ''}`
            : `${formatWeightKg(progress.deliveredKg)} llevados`;
    const readyToClose = isOrderInProgress(wasteRequest) && progress.closeSuggested;
    return (
        <span className="flex w-full max-w-36 flex-col gap-1">
            {readyToClose && (
                <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 />
                    Lista para cerrar
                </Badge>
            )}
            <span className="text-xs tabular-nums text-muted-foreground">{label}</span>
            {progress.percent !== null && <WasteRequestProgressBar progress={progress} className="h-1.5" />}
        </span>
    );
}
