import type { WasteRequest } from '@repo/shared';
import { formatDateOnly } from '../../../../lib/date-only';
import { usePortalTicketNumberFormatter } from '../../../../lib/ticket-number';
import { formatWeightKg } from '../../../../lib/weighing';
import { shouldShowWasteRequestProgress } from '../../orders/lib/waste-request-progress';
import { WasteRequestProgressBar } from '../../orders/components/WasteRequestProgressSection';
import { Section } from './PortalDetailParts';
import { usePortalTerms } from '../lib/portal-terms';

const percentFormatter = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });

export function PortalProgressSection({
    wasteRequest,
    variant,
}: {
    wasteRequest: WasteRequest;
    variant?: 'card' | 'inline';
}) {
    const terms = usePortalTerms();
    const formatTicket = usePortalTicketNumberFormatter(wasteRequest.organizationId);
    const progress = wasteRequest.progress;
    if (!progress || !shouldShowWasteRequestProgress(wasteRequest) || progress.deliveredKg <= 0) return null;
    const known = progress.requestedKg !== null;
    const items = progress.items.filter((item) => item.deliveredKg > 0 || item.requestedKg !== null);

    return (
        <Section title="Avance" hint={`Kilos de tus ${terms.items} pesados ${terms.siteIn}.`} variant={variant}>
            <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium text-foreground tabular-nums">
                        {formatWeightKg(progress.deliveredKg)}
                        {known && (
                            <span className="font-normal text-muted-foreground">
                                {' '}
                                de {formatWeightKg(progress.requestedKg ?? 0)}
                            </span>
                        )}
                    </span>
                    {progress.percent !== null && (
                        <span className="text-muted-foreground tabular-nums">
                            {percentFormatter.format(progress.percent)} %
                            {(progress.overageKg ?? 0) > 0 && ` · +${formatWeightKg(progress.overageKg ?? 0)}`}
                        </span>
                    )}
                </div>
                {known && <WasteRequestProgressBar progress={progress} />}
                {known && (progress.shortfallKg ?? 0) > 0 && (
                    <p className="text-xs text-muted-foreground">Faltan {formatWeightKg(progress.shortfallKg ?? 0)}.</p>
                )}
                {items.length > 0 && (
                    <ul className="flex flex-col divide-y divide-border text-sm">
                        {items.map((item) => (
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
                )}
                {progress.trips.length > 0 && (
                    <ul className="flex flex-col gap-1 border-t border-border pt-3 text-xs text-muted-foreground">
                        {progress.trips.map((trip) => (
                            <li key={trip.tripId} className="flex items-baseline justify-between gap-3">
                                <span>
                                    {trip.ticketNumber !== null ? `Tiquete N.º ${formatTicket(trip.ticketNumber)}` : 'Pesaje'} ·{' '}
                                    {formatDateOnly(trip.serviceDate)}
                                </span>
                                <span className="font-medium tabular-nums text-foreground">
                                    {formatWeightKg(trip.allocatedKg)}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </Section>
    );
}
