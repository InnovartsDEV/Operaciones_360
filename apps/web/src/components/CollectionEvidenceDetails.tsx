import type { CollectionEvidence } from '@repo/shared';
import { Building2, CalendarClock, ClipboardCheck, FileText, Hash, Truck, User, type LucideIcon } from 'lucide-react';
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
            label: 'Fecha de recolección',
            value: formatEvidenceDateTime(evidence.recordedAt),
            Icon: CalendarClock,
        },
        {
            label: 'Resultado',
            value: EXECUTION_RESULT_LABEL[evidence.executionResult],
            Icon: ClipboardCheck,
            tone: EXECUTION_RESULT_TONE[evidence.executionResult],
        },
        {
            label: 'N.º de manifiesto',
            value: evidence.manifestNumber ?? '—',
            Icon: Hash,
        },
        ...(evidence.receivedByName
            ? [{ label: 'Recibido por', value: evidence.receivedByName, Icon: User }]
            : []),
        ...(evidence.receivedByDocument
            ? [{ label: 'Documento de quien recibe', value: evidence.receivedByDocument, Icon: FileText }]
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
                <div className="flex flex-col gap-2">
                    <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                        Residuos recolectados
                    </p>
                    <div className="overflow-hidden rounded-lg border border-border">
                        <div className="hidden grid-cols-[1.3fr_1.3fr_auto] gap-3 border-b border-border bg-muted/40 px-3 py-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase sm:grid">
                            <span>Residuo</span>
                            <span>Celda de disposición</span>
                            <span className="text-right">Cantidad</span>
                        </div>
                        <div className="flex flex-col divide-y divide-border">
                            {evidence.discharges.map((discharge, index) => (
                                <div
                                    key={`${discharge.wasteTypeName ?? 'residuo'}-${index}`}
                                    className="grid gap-1 px-3 py-2.5 text-[13px] sm:grid-cols-[1.3fr_1.3fr_auto] sm:items-baseline sm:gap-3"
                                >
                                    <span className="font-medium text-foreground">
                                        {discharge.wasteTypeName ?? 'Residuo'}
                                    </span>
                                    <span className="text-xs text-muted-foreground sm:text-[13px]">
                                        <span className="sm:hidden">Celda de disposición: </span>
                                        {discharge.disposalCellName ?? '—'}
                                    </span>
                                    <span className="text-xs text-muted-foreground tabular-nums sm:text-right sm:text-[13px] sm:font-medium sm:text-foreground">
                                        <span className="sm:hidden">Cantidad: </span>
                                        {discharge.quantity}
                                        {discharge.measurementUnitName
                                            ? ` ${discharge.measurementUnitName}`
                                            : ''}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {evidence.signature && (
                <div className="flex flex-col gap-2">
                    <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                        Firma de quien recibe
                    </p>
                    <div className="overflow-hidden rounded-lg border border-border bg-white p-2">
                        <img
                            src={photoUrl(evidence.signature.id)}
                            alt="Firma de quien recibe"
                            loading="lazy"
                            className="max-h-48 w-full object-contain"
                        />
                    </div>
                </div>
            )}

            {evidence.photos.length > 0 ? (
                <EvidenceGallery
                    photos={evidence.photos}
                    photoUrl={photoUrl}
                    filenameBase={`evidencia-${evidence.serviceNumber ?? evidence.scheduledServiceId.slice(0, 8)}`}
                />
            ) : evidence.signature || evidence.receivedByName || evidence.receivedByDocument ? null : (
                <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
                    Sin evidencias registradas
                </p>
            )}
        </div>
    );
}
