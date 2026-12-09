import { useState } from 'react';
import type { QuoteRequiredDocument, QuoteAuthorizationDocuments } from '@repo/shared';
import { Skeleton } from '../../../../components/ui/skeleton';
import { DocumentViewerDialog } from '../../../../components/DocumentViewerDialogLazy';
import { QuoteDocumentRow } from '../../orders/components/QuoteDocumentRow';
import { groupByKind, requiredQuoteDocumentsHint } from '../../orders/lib/quote-documents';
import { Section } from './PortalDetailParts';

export function PortalQuoteDocumentsSection({
    wasteRequestId,
    quoteDocuments,
    uploadingKind,
    onUpload,
    sectionVariant,
    scope = 'required',
}: {
    wasteRequestId: string;
    quoteDocuments: QuoteAuthorizationDocuments | undefined;
    uploadingKind: string | null;
    onUpload: (documentKind: string, file: File) => void;
    sectionVariant?: 'card' | 'inline';
    scope?: 'required' | 'optional';
}) {
    const [viewingId, setViewingId] = useState<string | null>(null);
    const optional = scope === 'optional';

    if (!quoteDocuments) {
        if (optional) return null;
        return (
            <Section title="Documentos para autorizar" variant={sectionVariant}>
                <Skeleton className="h-16 w-full rounded-lg" />
            </Section>
        );
    }

    const catalog = optional
        ? quoteDocuments.optionalDocumentCatalog
        : quoteDocuments.quoteDocumentCatalog;
    if (!catalog.length) return null;

    const uploaded = optional
        ? quoteDocuments.uploadedOptionalDocuments
        : quoteDocuments.uploadedQuoteDocuments;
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
            highlight={!optional}
        />
    );

    return (
        <>
            {optional ? (
                <Section
                    title="Documentos adicionales (opcional)"
                    hint="No son obligatorios para aceptar la cotización. Cárgalos solo si los tienes."
                    variant={sectionVariant}
                >
                    {catalog.map(renderRow)}
                </Section>
            ) : (
                <Section
                    title="Documentos para autorizar"
                    hint="Adjunta los soportes que habilitan la ejecución del servicio."
                    variant={sectionVariant}
                >
                    <p className="text-sm text-muted-foreground">
                        {requiredQuoteDocumentsHint(catalog)}
                    </p>
                    {catalog.map(renderRow)}
                </Section>
            )}
            <DocumentViewerDialog
                open={viewing !== null}
                onOpenChange={(open) => !open && setViewingId(null)}
                documents={
                    viewing
                        ? [
                              {
                                  uri: `${import.meta.env.VITE_API_URL}/api/customer-portal/waste-requests/${wasteRequestId}/documents/${viewing.id}`,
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
