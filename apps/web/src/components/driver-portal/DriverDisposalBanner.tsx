import type { DriverDisposal, DriverDisposalSite } from '@repo/shared';
import { CheckCircle2, Clock, Factory, MapPin, Scale } from 'lucide-react';
import { cn } from '../../lib/utils';
import { formatTime } from '../../lib/driver-portal';
import { DisposalTripStatusBadge } from '../disposal-trip-status-badge';

type ActiveDisposal = Exclude<DriverDisposal, { status: 'NONE' }>;

function joinSiteNames(sites: DriverDisposalSite[]) {
    const names = sites.map((site) => site.name);
    if (names.length <= 1) return names[0] ?? '';
    return `${names.slice(0, -1).join(', ')} o ${names[names.length - 1]}`;
}

function headline(disposal: ActiveDisposal) {
    const site = disposal.sites[0]?.name;
    if (disposal.status === 'EN_PLANTA') return site ? `En planta: ${site}` : 'Vehículo en planta';
    if (disposal.status === 'FINALIZADO') return site ? `Descarga finalizada en ${site}` : 'Descarga finalizada';
    return disposal.sites.length > 0
        ? `Dirígete a ${joinSiteNames(disposal.sites)}`
        : 'Dirígete al sitio de disposición final';
}

function detail(disposal: ActiveDisposal) {
    const plate = disposal.vehicle?.plate;
    if (disposal.status === 'EN_PLANTA') {
        const entry = disposal.trip?.entryAt ? ` a las ${formatTime(disposal.trip.entryAt)}` : '';
        return `Ingreso a báscula registrado${entry}. Descarga y pasa por la báscula de salida.`;
    }
    if (disposal.status === 'FINALIZADO') {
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
