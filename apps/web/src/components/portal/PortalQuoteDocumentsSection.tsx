import { useState } from 'react';
import type { QuoteRequiredDocument, QuoteAuthorizationDocuments } from '@repo/shared';
import { Skeleton } from '../ui/skeleton';
import { DocumentViewerDialog } from '../DocumentViewerDialogLazy';
import { QuoteDocumentRow } from '../quote/QuoteDocumentRow';
import { groupByKind, requiredQuoteDocumentsHint } from '../../lib/quote-documents';
import { Section } from './PortalDetailParts';

export function PortalQuoteDocumentsSection({
    wasteRequestId,
    quoteDocuments,
    uploadingKind,
    onUpload,
    sectionVariant,
}: {
    wasteRequestId: string;
    quoteDocuments: QuoteAuthorizationDocuments | undefined;
    uploadingKind: string | null;
    onUpload: (documentKind: string, file: File) => void;
    sectionVariant?: 'card' | 'inline';
}) {
    const [viewingId, setViewingId] = useState<string | null>(null);

    if (!quoteDocuments) {
        return (
            <Section title="Documentos para autorizar" variant={sectionVariant}>
                <Skeleton className="h-16 w-full rounded-lg" />
            </Section>
        );
    }

    const hasRequired = quoteDocuments.quoteDocumentCatalog.length > 0;
    const hasOptional = quoteDocuments.optionalDocumentCatalog.length > 0;
    if (!hasRequired && !hasOptional) return null;

    const uploaded = [
        ...quoteDocuments.uploadedQuoteDocuments,
        ...quoteDocuments.uploadedOptionalDocuments,
    ];
    const uploadedByCode = groupByKind(uploaded);
    const viewing = uploaded.find((doc) => doc.id === viewingId) ?? null;
    const busy = uploadingKind !== null;

    const renderRow = (doc: QuoteRequiredDocument) => (
        <QuoteDocumentRow
            key={doc.code}
            doc={doc}
            uploaded={uploadedByCode.get(doc.code) ?? []}
            pending={uploadingKind === doc.code}
            disabled={busy}
            onView={setViewingId}
            onUpload={(file) => onUpload(doc.code, file)}
        />
    );

    return (
        <>
            <Section
                title="Documentos para autorizar"
                hint="Adjunta los soportes que habilitan la ejecución del servicio."
                variant={sectionVariant}
            >
                {hasRequired && (
                    <>
                        <p className="text-sm text-muted-foreground">
                            {requiredQuoteDocumentsHint(quoteDocuments.quoteDocumentCatalog)}
                        </p>
                        {quoteDocuments.quoteDocumentCatalog.map(renderRow)}
                    </>
                )}
                {hasOptional && (
                    <>
                        <p className="pt-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                            Documentos adicionales
                        </p>
                        {quoteDocuments.optionalDocumentCatalog.map(renderRow)}
                    </>
                )}
            </Section>
            <DocumentViewerDialog
                open={viewing !== null}
                onOpenChange={(open) => !open && setViewingId(null)}
                documents={
                    viewing
                        ? [
                              {
                                  uri: `${import.meta.env.VITE_API_URL}/api/client-portal/waste-requests/${wasteRequestId}/documents/${viewing.id}`,
                                  fileType: viewing.mimeType,
                                  fileName: viewing.name,
                              },
                          ]
                        : []
                }
            />
        </>
    );
}
