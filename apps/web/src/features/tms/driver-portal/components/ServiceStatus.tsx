import {
    isScheduledServiceOverdue,
    type DriverCollectionDischarge,
    type DriverServiceDetail,
    type DriverServiceItem,
} from '@repo/shared';
import { AlertTriangle, CheckCircle2, ClipboardCheck, Clock, Scale, Truck, UserCheck, XCircle, type LucideIcon } from 'lucide-react';
import { Badge } from '../../../../components/ui/badge';
import { cn } from '../../../../lib/utils';
import { useDriverTerms, type DriverTerms } from '../lib/driver-terms';
import { collectionPhotoUrl, formatTime } from '../lib/driver-portal';

type Status = DriverServiceItem['status'];

const STATUS_META: Record<Status, { icon: LucideIcon; className: string }> = {
    PROGRAMADO: {
        icon: Clock,
        className: 'border-transparent bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300',
    },
    CONFIRMADO: {
        icon: UserCheck,
        className: 'border-transparent bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300',
    },
    EN_RUTA: {
        icon: Truck,
        className: 'border-transparent bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300',
    },
    RECOLECTANDO: {
        icon: ClipboardCheck,
        className: 'border-transparent bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300',
    },
    PENDIENTE_INGRESO: {
        icon: Scale,
        className: 'border-transparent bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
    },
    EJECUTADO: {
        icon: CheckCircle2,
        className: 'border-transparent bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300',
    },
    CANCELADO: {
        icon: XCircle,
        className: 'border-transparent bg-muted text-muted-foreground',
    },
};

function statusMeta(terms: DriverTerms): Record<Status, { label: string; icon: LucideIcon; className: string }> {
    return {
        PROGRAMADO: { ...STATUS_META.PROGRAMADO, label: 'Programado' },
        CONFIRMADO: { ...STATUS_META.CONFIRMADO, label: 'Confirmado' },
        EN_RUTA: { ...STATUS_META.EN_RUTA, label: 'En ruta' },
        RECOLECTANDO: { ...STATUS_META.RECOLECTANDO, label: terms.collectingTitle },
        PENDIENTE_INGRESO: {
            ...STATUS_META.PENDIENTE_INGRESO,
            label: terms.weighingEnabled ? 'Pendiente de ingreso' : 'Completado',
        },
        EJECUTADO: { ...STATUS_META.EJECUTADO, label: 'Completado' },
        CANCELADO: { ...STATUS_META.CANCELADO, label: 'Cancelado' },
    };
}

function displayStatus(status: Status, terms: DriverTerms): Status {
    return status === 'PENDIENTE_INGRESO' && !terms.weighingEnabled ? 'EJECUTADO' : status;
}

const TIMELINE: Status[] = ['PROGRAMADO', 'CONFIRMADO', 'EN_RUTA', 'RECOLECTANDO', 'EJECUTADO'];
const TIMELINE_WITH_ENTRY: Status[] = [
    'PROGRAMADO',
    'CONFIRMADO',
    'EN_RUTA',
    'RECOLECTANDO',
    'PENDIENTE_INGRESO',
    'EJECUTADO',
];

function timelineFor(status: Status, entryAt: string | null = null, terms: DriverTerms): Status[] {
    if (!terms.weighingEnabled) return TIMELINE;
    return status === 'PENDIENTE_INGRESO' || entryAt ? TIMELINE_WITH_ENTRY : TIMELINE;
}

function stepLabel(step: string, terms: DriverTerms): string {
    const labels: Record<string, string> = {
        PROGRAMADO: 'Programado',
        CONFIRMADO: 'Confirmado por tripulación',
        EN_RUTA: 'En ruta',
        RECOLECTANDO: terms.collectingTitle,
        PENDIENTE_INGRESO: 'Pendiente de ingreso',
        EJECUTADO: 'Completado',
    };
    return labels[step] ?? step;
}

const ENTERED_AT_SCALE_LABEL = 'Completado · ingresado a báscula';

export function ServiceStatusBadge({ status, className }: { status: Status; className?: string }) {
    const terms = useDriverTerms();
    const meta = statusMeta(terms)[displayStatus(status, terms)];
    const Icon = meta.icon;
    return (
        <Badge className={cn('shrink-0', meta.className, className)}>
            <Icon aria-hidden="true" />
            {meta.label}
        </Badge>
    );
}

export function ServiceOverdueBadge({
    service,
    className,
}: {
    service: Pick<DriverServiceItem, 'status' | 'serviceDate'>;
    className?: string;
}) {
    if (!isScheduledServiceOverdue(service, new Date())) return null;
    return (
        <Badge
            className={cn(
                'shrink-0 border-transparent bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
                className,
            )}
        >
            <AlertTriangle aria-hidden="true" />
            Atrasado
        </Badge>
    );
}

export function ServiceTimeline({ status }: { status: Status }) {
    const terms = useDriverTerms();
    const effectiveStatus = displayStatus(status, terms);
    const timeline = timelineFor(effectiveStatus, null, terms);
    const current = timeline.indexOf(effectiveStatus);
    const meta = statusMeta(terms);
    return (
        <ol className="flex gap-2" aria-label="Avance del servicio">
            {timeline.map((step, index) => (
                <li
                    key={step}
                    className="flex flex-1 flex-col gap-1"
                    aria-current={index === current ? 'step' : undefined}
                >
                    <span className={cn('h-1.5 rounded-full', index <= current ? 'bg-primary' : 'bg-muted')} />
                    <span
                        className={cn(
                            'hidden text-[11px] sm:block',
                            index === current ? 'font-medium text-foreground' : 'text-muted-foreground',
                        )}
                    >
                        {meta[step].label}
                    </span>
                </li>
            ))}
        </ol>
    );
}

function formatDischarge(discharge: DriverCollectionDischarge) {
    const quantity = discharge.measurementUnitName
        ? `${discharge.quantity} ${discharge.measurementUnitName}`
        : String(discharge.quantity);
    return `${discharge.wasteTypeName} (${quantity})`;
}

function stepTimestamp(step: Status, service: DriverServiceDetail) {
    switch (step) {
        case 'CONFIRMADO':
            return service.confirmedAt;
        case 'EN_RUTA':
            return service.startedAt;
        case 'RECOLECTANDO':
            return service.arrivedAt;
        case 'PENDIENTE_INGRESO':
            return service.completedAt;
        case 'EJECUTADO':
            if (service.status !== 'EJECUTADO') return null;
            return service.entryAt ?? service.completedAt;
        default:
            return null;
    }
}

export function ServiceTimelineDetailed({ service }: { service: DriverServiceDetail }) {
    const terms = useDriverTerms();
    const effectiveStatus = displayStatus(service.status, terms);
    const timeline = timelineFor(effectiveStatus, service.entryAt, terms);
    const current = timeline.indexOf(effectiveStatus);
    const collection = service.collection;
    const stepLabelFor = (step: Status) =>
        step === 'EJECUTADO' && terms.weighingEnabled && service.entryAt
            ? ENTERED_AT_SCALE_LABEL
            : stepLabel(step, terms);
    return (
        <ol className="flex flex-col" aria-label="Línea de tiempo del servicio">
            {timeline.map((step, index) => {
                const done = index < current || (index === current && step === 'EJECUTADO');
                const active = index === current && !done;
                const timestamp = stepTimestamp(step, service);
                const last = index === timeline.length - 1;
                return (
                    <li key={step} className="flex gap-3" aria-current={active ? 'step' : undefined}>
                        <div className="flex flex-col items-center">
                            <span
                                className={cn(
                                    'flex size-6 shrink-0 items-center justify-center rounded-full border-2',
                                    done && 'border-primary bg-primary text-primary-foreground',
                                    active && 'border-primary bg-background',
                                    !done && !active && 'border-border bg-background',
                                )}
                            >
                                {done ? (
                                    <CheckCircle2 className="size-4" aria-hidden="true" />
                                ) : (
                                    active && <span className="size-2 rounded-full bg-primary" />
                                )}
                            </span>
                            {!last && <span className={cn('my-1 w-0.5 flex-1', done ? 'bg-primary' : 'bg-border')} />}
                        </div>
                        <div className={cn('flex min-w-0 flex-1 flex-col gap-2', !last && 'pb-5')}>
                            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                                <span
                                    className={cn(
                                        'text-sm',
                                        done || active ? 'font-semibold text-foreground' : 'text-muted-foreground',
                                    )}
                                >
                                    {stepLabelFor(step)}
                                </span>
                                {timestamp && (
                                    <span className="text-xs text-muted-foreground tabular-nums">
                                        {formatTime(timestamp)}
                                    </span>
                                )}
                            </div>
                            {step === 'RECOLECTANDO' && collection && (
                                <div className="flex gap-3 rounded-lg border border-border bg-muted/40 p-3">
                                    {collection.photos.length > 0 && (
                                        <ul className="flex max-w-[9rem] shrink-0 flex-wrap content-start gap-1.5">
                                            {collection.photos.map((photo, index) => (
                                                <li key={photo.id}>
                                                    <a
                                                        href={collectionPhotoUrl(service.id, photo.id)}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="block rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                                    >
                                                        <img
                                                            src={collectionPhotoUrl(service.id, photo.id)}
                                                            alt={`Evidencia ${index + 1} ${terms.collectionEvidenceAlt}`}
                                                            className="size-14 rounded-md border border-border object-cover"
                                                        />
                                                    </a>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                    <dl className="flex min-w-0 flex-1 flex-col gap-1 text-xs">
                                        <div>
                                            <dt className="text-muted-foreground">Manifiesto</dt>
                                            <dd className="font-medium text-foreground">
                                                {collection.manifestNumber ?? '—'}
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="text-muted-foreground">{terms.itemTypeTitle}</dt>
                                            <dd className="font-medium text-foreground">
                                                {collection.discharges.length > 0
                                                    ? collection.discharges
                                                          .map(formatDischarge)
                                                          .join(', ')
                                                    : '—'}
                                            </dd>
                                        </div>
                                        {collection.receivedByName && (
                                            <div>
                                                <dt className="text-muted-foreground">Recibido por</dt>
                                                <dd className="font-medium text-foreground">
                                                    {collection.receivedByName}
                                                </dd>
                                            </div>
                                        )}
                                        {collection.receivedByDocument && (
                                            <div>
                                                <dt className="text-muted-foreground">Documento de quien recibe</dt>
                                                <dd className="font-medium text-foreground">
                                                    {collection.receivedByDocument}
                                                </dd>
                                            </div>
                                        )}
                                        {collection.signature && (
                                            <div className="flex flex-col gap-1">
                                                <dt className="text-muted-foreground">Firma de quien recibe</dt>
                                                <dd>
                                                    <a
                                                        href={collectionPhotoUrl(service.id, collection.signature.id)}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-block rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                                    >
                                                        <img
                                                            src={collectionPhotoUrl(service.id, collection.signature.id)}
                                                            alt="Firma de quien recibe"
                                                            loading="lazy"
                                                            className="max-h-24 rounded-md border border-border bg-white object-contain"
                                                        />
                                                    </a>
                                                </dd>
                                            </div>
                                        )}
                                    </dl>
                                </div>
                            )}
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}
