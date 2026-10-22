import type { CollectionEvidence } from '@repo/shared';
import { formatEvidenceDateTime } from '../lib/collection-evidence';
import { EvidenceGallery } from './EvidenceGallery';

const EXECUTION_RESULT_LABEL: Record<CollectionEvidence['executionResult'], string> = {
    EJECUTADO: 'Ejecutado',
    PARCIAL: 'Parcial',
    NO_EJECUTADO: 'No ejecutado',
};

type CollectionEvidenceDetailsProps = {
    evidence: CollectionEvidence;
    photoUrl: (photoId: string) => string;
    showClient?: boolean;
};

export function CollectionEvidenceDetails({ evidence, photoUrl, showClient = true }: CollectionEvidenceDetailsProps) {
    return (
        <div className="flex flex-col gap-3">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
                {showClient && (
                    <div>
                        <dt className="text-xs text-muted-foreground">Cliente</dt>
                        <dd className="text-foreground">{evidence.clientName ?? '—'}</dd>
                    </div>
                )}
                <div>
                    <dt className="text-xs text-muted-foreground">Servicio</dt>
                    <dd className="text-foreground">{evidence.serviceNumber ?? evidence.scheduledServiceId.slice(0, 8)}</dd>
                </div>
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
            {evidence.photos.length > 0 ? (
                <EvidenceGallery
                    photos={evidence.photos}
                    photoUrl={photoUrl}
                    filenameBase={`evidencia-${evidence.serviceNumber ?? evidence.scheduledServiceId.slice(0, 8)}`}
                />
            ) : (
                <p className="text-sm text-muted-foreground">Sin evidencias registradas</p>
            )}
        </div>
    );
}
