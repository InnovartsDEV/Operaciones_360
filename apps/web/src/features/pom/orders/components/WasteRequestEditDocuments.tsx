import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isSupportDocument, type Parameter, type WasteRequestDocument } from '@repo/shared';
import { Download, Eye, FileUp, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { useWasteRequestCatalogs } from '../../../../lib/waste-request-catalogs';
import { Button } from '../../../../components/ui/button';
import { WizardSection } from './wizard/WizardSection';
import { DocumentViewerDialog } from '../../../../components/DocumentViewerDialogLazy';

const ACCEPTED = '.pdf,.jpg,.jpeg,.png';
const MAX_BYTES = 10 * 1024 * 1024;

function formatBytes(bytes: number) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function DocumentRow({
    label,
    templateUrl,
    uploaded,
    canManage,
    isPending,
    isRemoving,
    onSelectFile,
    onRemove,
    onView,
}: {
    label: string;
    templateUrl?: string | null;
    uploaded: WasteRequestDocument | undefined;
    canManage: boolean;
    isPending: boolean;
    isRemoving: boolean;
    onSelectFile: (file: File) => void;
    onRemove: () => void;
    onView: () => void;
}) {
    const inputId = `edit-doc-input-${label}-${uploaded?.id ?? 'empty'}`;
    return (
        <div
            className={`flex items-center justify-between gap-3 rounded-lg border p-3 ${
                uploaded ? 'border-primary/30 bg-primary/5' : 'border-border'
            }`}
        >
            <div className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate text-sm font-medium text-foreground">{label}</span>
                <span className="truncate text-xs text-muted-foreground">
                    {uploaded ? `${uploaded.originalName} · ${formatBytes(uploaded.sizeBytes)}` : 'Sin cargar'}
                </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
                {templateUrl && (
                    <Button asChild variant="outline" size="sm">
                        <a href={templateUrl} target="_blank" rel="noreferrer">
                            <Download />
                            Plantilla
                        </a>
                    </Button>
                )}
                {uploaded && (
                    <Button type="button" variant="ghost" size="icon-sm" onClick={onView}>
                        <Eye />
                        <span className="sr-only">Ver</span>
                    </Button>
                )}
                {canManage && (
                    <>
                        <label
                            htmlFor={inputId}
                            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-input px-2.5 text-sm font-medium hover:bg-accent"
                        >
                            <FileUp className="size-3.5 shrink-0" />
                            {isPending ? 'Cargando…' : uploaded ? 'Reemplazar' : 'Cargar'}
                        </label>
                        <input
                            id={inputId}
                            type="file"
                            accept={ACCEPTED}
                            className="hidden"
                            disabled={isPending}
                            onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (!file) return;
                                if (file.size > MAX_BYTES) {
                                    toast.error('El archivo supera los 10 MB.');
                                    return;
                                }
                                onSelectFile(file);
                            }}
                        />
                        {uploaded && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                className="text-destructive hover:text-destructive"
                                disabled={isRemoving}
                                onClick={onRemove}
                            >
                                <Trash2 />
                                <span className="sr-only">Quitar</span>
                            </Button>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}

export function WasteRequestEditDocuments({
    wasteRequestId,
    canManage,
}: {
    wasteRequestId: string;
    canManage: boolean;
}) {
    const queryClient = useQueryClient();
    const documentsQueryKey = ['waste-request-documents', wasteRequestId];
    const [viewingDocument, setViewingDocument] = useState<WasteRequestDocument | null>(null);
    const [pendingKind, setPendingKind] = useState<string | null>(null);
    const [removingId, setRemovingId] = useState<string | null>(null);

    const { data: documents } = useQuery({
        queryKey: documentsQueryKey,
        queryFn: () =>
            apiClient.get<WasteRequestDocument[]>(`/api/orders/${wasteRequestId}/documents`),
    });

    const { data: catalogs } = useWasteRequestCatalogs();
    const catalogItems = catalogs?.requiredDocument ?? [];
    const requiredDocuments = catalogItems.filter((p) => !isSupportDocument(p.attributes));
    const supportDocuments = catalogItems.filter((p) => isSupportDocument(p.attributes));
    const quoteDocuments = catalogs?.requiredQuoteDocument ?? [];
    const signableDocuments = catalogs?.signableDocument ?? [];

    const uploadedByKind: Record<string, WasteRequestDocument> = {};
    for (const document of documents ?? []) {
        uploadedByKind[document.documentKind] = document;
    }
    const catalogKinds = new Set(
        [...requiredDocuments, ...supportDocuments, ...quoteDocuments].map((p) => p.code),
    );
    const extraDocuments = (documents ?? []).filter((d) => !catalogKinds.has(d.documentKind));
    const nameByCode = (code: string) =>
        [...catalogItems, ...quoteDocuments, ...signableDocuments].find((p) => p.code === code)
            ?.name ?? code;

    const upload = useMutation({
        mutationFn: ({ documentKind, file }: { documentKind: string; file: File }) => {
            const formData = new FormData();
            formData.append('documentKind', documentKind);
            formData.append('file', file);
            return apiClient.postForm<WasteRequestDocument>(
                `/api/orders/${wasteRequestId}/documents`,
                formData,
            );
        },
        onMutate: ({ documentKind }) => setPendingKind(documentKind),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: documentsQueryKey });
            toast.success('Documento cargado.');
        },
        onError: (error) =>
            toast.error((error as ApiError).message ?? 'No se pudo cargar el documento.'),
        onSettled: () => setPendingKind(null),
    });

    const remove = useMutation({
        mutationFn: (documentId: string) =>
            apiClient.delete(`/api/orders/${wasteRequestId}/documents/${documentId}`),
        onMutate: (documentId) => setRemovingId(documentId),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: documentsQueryKey });
            toast.success('Documento eliminado.');
        },
        onError: (error) =>
            toast.error((error as ApiError).message ?? 'No se pudo eliminar el documento.'),
        onSettled: () => setRemovingId(null),
    });

    if (!documents?.length && !canManage) {
        return null;
    }

    const renderGroup = (title: string, items: Parameter[]) =>
        items.length > 0 && (
            <WizardSection title={title}>
                <div className="flex flex-col gap-2">
                    {items.map((item) => (
                        <DocumentRow
                            key={item.id}
                            label={item.name}
                            templateUrl={
                                typeof item.attributes.url === 'string' ? item.attributes.url : null
                            }
                            uploaded={uploadedByKind[item.code]}
                            canManage={canManage}
                            isPending={pendingKind === item.code}
                            isRemoving={removingId === uploadedByKind[item.code]?.id}
                            onSelectFile={(file) => upload.mutate({ documentKind: item.code, file })}
                            onRemove={() => {
                                const doc = uploadedByKind[item.code];
                                if (doc) remove.mutate(doc.id);
                            }}
                            onView={() => setViewingDocument(uploadedByKind[item.code] ?? null)}
                        />
                    ))}
                </div>
            </WizardSection>
        );

    return (
        <div className="flex flex-col gap-6">
            {renderGroup('Documentos obligatorios', requiredDocuments)}
            {renderGroup('Documentos de soporte', supportDocuments)}
            {renderGroup('Documentos para autorizar la cotización', quoteDocuments)}
            {extraDocuments.length > 0 && (
                <WizardSection title="Otros documentos">
                    <div className="flex flex-col gap-2">
                        {extraDocuments.map((document) => (
                            <DocumentRow
                                key={document.id}
                                label={nameByCode(document.documentKind)}
                                uploaded={document}
                                canManage={canManage}
                                isPending={pendingKind === document.documentKind}
                                isRemoving={removingId === document.id}
                                onSelectFile={(file) =>
                                    upload.mutate({ documentKind: document.documentKind, file })
                                }
                                onRemove={() => remove.mutate(document.id)}
                                onView={() => setViewingDocument(document)}
                            />
                        ))}
                    </div>
                </WizardSection>
            )}

            <DocumentViewerDialog
                open={viewingDocument !== null}
                onOpenChange={(open) => !open && setViewingDocument(null)}
                documents={
                    viewingDocument
                        ? [
                              {
                                  uri: `${import.meta.env.VITE_API_URL}/api/orders/${wasteRequestId}/documents/${viewingDocument.id}`,
                                  fileType: viewingDocument.mimeType,
                                  fileName: viewingDocument.originalName,
                              },
                          ]
                        : []
                }
            />
        </div>
    );
}
