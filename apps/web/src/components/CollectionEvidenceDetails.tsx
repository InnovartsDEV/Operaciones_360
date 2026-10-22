import type { CollectionEvidence } from '@repo/shared';
import { Building2, CalendarClock, ClipboardCheck, Hash, Truck, type LucideIcon } from 'lucide-react';
import { formatEvidenceDateTime } from '../lib/collection-evidence';
import { cn } from '../lib/utils';
import { EvidenceGallery } from './EvidenceGallery';

const EXECUTION_RESULT_LABEL: Record<CollectionEvidence['executionResult'], string> = {
    EJECUTADO: 'Ejecutado',
    PARCIAL: 'Parcial',
    NO_EJECUTADO: 'No ejecutado',
};

const EXECUTION_RESULT_TONE: Record<CollectionEvidence['executionResult'], string> = {
    EJECUTADO: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    PARCIAL: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    NO_EJECUTADO: 'bg-destructive/10 text-destructive',
};

type CollectionEvidenceDetailsProps = {
    evidence: CollectionEvidence;
    photoUrl: (photoId: string) => string;
    showClient?: boolean;
};

export function CollectionEvidenceDetails({
    evidence,
    photoUrl,
    showClient = true,
}: CollectionEvidenceDetailsProps) {
    const tiles: { label: string; value: string; Icon: LucideIcon; tone?: string }[] = [
        ...(showClient
            ? [{ label: 'Cliente', value: evidence.clientName ?? '—', Icon: Building2 }]
            : []),
        {
            label: 'Servicio',
            value: evidence.serviceNumber ?? evidence.scheduledServiceId.slice(0, 8),
            Icon: Truck,
        },
        {
            label: 'Recolección',
            value: formatEvidenceDateTime(evidence.recordedAt),
            Icon: CalendarClock,
        },
        {
            label: 'Resultado',
            value: EXECUTION_RESULT_LABEL[evidence.executionResult],
            Icon: ClipboardCheck,
            tone: EXECUTION_RESULT_TONE[evidence.executionResult],
        },
        ...(evidence.manifestNumber
            ? [{ label: 'N.º de manifiesto', value: evidence.manifestNumber, Icon: Hash }]
            : []),
    ];

    return (
        <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {tiles.map((tile) => (
                    <div
                        key={tile.label}
                        className="flex items-start gap-2.5 rounded-lg border border-border p-3"
                    >
                        <span
                            className={cn(
                                'flex size-8 shrink-0 items-center justify-center rounded-md',
                                tile.tone ?? 'bg-muted text-muted-foreground',
                            )}
                        >
                            <tile.Icon className="size-4" />
                        </span>
                        <div className="flex min-w-0 flex-col gap-0.5">
                            <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                                {tile.label}
                            </span>
                            <span className="text-[13px] leading-snug font-medium text-foreground">
                                {tile.value}
                            </span>
                        </div>
                    </div>
                ))}
            </div>

            {evidence.discharges.length > 0 && (
                <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
                    <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                        Residuos recolectados
                    </p>
                    {evidence.discharges.map((discharge, index) => (
                        <div
                            key={`${discharge.wasteTypeName ?? 'residuo'}-${index}`}
                            className="flex items-baseline justify-between gap-4 text-[13px]"
                        >
                            <span className="min-w-0 truncate text-muted-foreground">
                                {discharge.wasteTypeName ?? 'Residuo'}
                            </span>
                            <span className="shrink-0 font-medium text-foreground">
                                {discharge.quantity}
                                {discharge.measurementUnitName
                                    ? ` ${discharge.measurementUnitName}`
                                    : ''}
                            </span>
                        </div>
                    ))}
                </div>
<<<<<<< HEAD
            )}

=======
                <div>
                    <dt className="text-xs text-muted-foreground">Recolección</dt>
                    <dd className="text-foreground">{formatEvidenceDateTime(evidence.recordedAt)}</dd>
                </div>
                <div>
                    <dt className="text-xs text-muted-foreground">Resultado</dt>
                    <dd className="text-foreground">{EXECUTION_RESULT_LABEL[evidence.executionResult]}</dd>
                </div>
                <div>
                    <dt className="text-xs text-muted-foreground">N.º de manifiesto</dt>
                    <dd className="text-foreground">{evidence.manifestNumber ?? '—'}</dd>
                </div>
                {evidence.discharges.length > 0 && (
                    <div className="col-span-2 sm:col-span-3">
                        <dt className="text-xs text-muted-foreground">Residuos recolectados</dt>
                        <dd>
                            <ul className="flex flex-col gap-1.5 text-foreground">
                                {evidence.discharges.map((discharge, index) => (
                                    <li
                                        key={`${discharge.wasteTypeName ?? 'residuo'}-${index}`}
                                        className="flex flex-wrap items-baseline justify-between gap-x-3"
                                    >
                                        <span>
                                            <span className="font-medium">{discharge.wasteTypeName ?? 'Residuo'}</span>
                                            <span className="block text-xs text-muted-foreground">
                                                Celda de disposición: {discharge.disposalCellName ?? '—'}
                                            </span>
                                        </span>
                                        <span className="tabular-nums">
                                            {discharge.quantity}
                                            {discharge.measurementUnitName ? ` ${discharge.measurementUnitName}` : ''}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </dd>
                    </div>
                )}
            </dl>
>>>>>>> 0a35b418192c94c78da6f5f54721266167f22824
            {evidence.photos.length > 0 ? (
                <EvidenceGallery
                    photos={evidence.photos}
                    photoUrl={photoUrl}
                    filenameBase={`evidencia-${evidence.serviceNumber ?? evidence.scheduledServiceId.slice(0, 8)}`}
                />
            ) : (
                <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
                    Sin evidencias registradas
                </p>
            )}
        </div>
    );
}
