import type { WasteRequestDocument } from '@repo/shared';
import { cn } from '../../../../lib/utils';
import { DocumentLink, Section } from './PortalDetailParts';

export function PortalQuoteContractSection({
    wasteRequestId,
    documents,
    awaitingResponse,
    sectionVariant,
}: {
    wasteRequestId: string;
    documents: WasteRequestDocument[];
    awaitingResponse: boolean;
    sectionVariant?: 'card' | 'inline';
}) {
    if (!documents.length) return null;

    const hasContract = documents.some((doc) => doc.documentKind === 'CONTRATO');
    const hint = awaitingResponse && hasContract
        ? 'Revisa la cotización y descarga el contrato para firmarlo antes de aceptar.'
        : 'Documentos generados para este servicio.';

    return (
        <Section title="Cotización y contrato" hint={hint} variant={sectionVariant}>
            <div
                className={cn(
                    'grid gap-3',
                    sectionVariant === 'inline' && 'grid-cols-2',
                )}
            >
                {documents.map((doc) => (
                    <div key={doc.id} className="flex flex-col gap-1.5">
                        <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                            {doc.documentKind === 'CONTRATO' ? 'Contrato' : 'Cotización'}
                        </span>
                        <DocumentLink wasteRequestId={wasteRequestId} document={doc} className="flex-1" />
                    </div>
                ))}
            </div>
        </Section>
    );
}
