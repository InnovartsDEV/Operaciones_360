import { EmptyState } from '@/components/empty-state';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { WasteRequest, WasteRequestDocument } from '@repo/shared';
import { Download, Eye, FileText, ImageIcon } from 'lucide-react';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { portalDateTime } from '../../../../lib/portal';
import { DocumentViewerDialog } from '../../../../components/DocumentViewerDialogLazy';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Skeleton } from '../../../../components/ui/skeleton';

function isViewable(mimeType: string) {
    return mimeType === 'application/pdf' || mimeType.startsWith('image/');
}

function documentUrl(wasteRequestId: string, documentId: string) {
    return `${import.meta.env.VITE_API_URL}/api/customer-portal/waste-requests/${wasteRequestId}/documents/${documentId}`;
}

export function PortalRequestDocumentsDialog({
    wasteRequest,
    onClose,
}: {
    wasteRequest: WasteRequest | null;
    onClose: () => void;
}) {
    const [viewing, setViewing] = useState<WasteRequestDocument | null>(null);

    const { data, isPending, error } = useQuery({
        queryKey: ['client-portal-waste-request-documents', wasteRequest?.id],
        queryFn: () =>
            apiClient.get<WasteRequestDocument[]>(
                `/api/customer-portal/waste-requests/${wasteRequest?.id}/documents`,
            ),
        enabled: !!wasteRequest,
    });

    const close = () => {
        setViewing(null);
        onClose();
    };

    return (
        <>
            <ResponsiveDialog open={!!wasteRequest} onOpenChange={(open) => !open && close()}>
                <ResponsiveDialogContent className="max-h-[85vh] overflow-y-auto overflow-x-hidden sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Documentos de la solicitud</DialogTitle>
                        <DialogDescription>
                            {wasteRequest
                                ? `${wasteRequest.folio} · ${wasteRequest.requesterName}`
                                : ''}
                        </DialogDescription>
                    </DialogHeader>

                    {isPending && (
                        <div className="flex flex-col gap-2">
                            <Skeleton className="h-14 w-full rounded-md" />
                            <Skeleton className="h-14 w-full rounded-md" />
                        </div>
                    )}

                    {error && (
                        <Alert variant="destructive">
                            <AlertDescription>
                                {(error as ApiError).message ??
                                    'No se pudieron cargar los documentos.'}
                            </AlertDescription>
                        </Alert>
                    )}

                    {!isPending && !error && !data?.length && (
                        <EmptyState
                            title="Sin documentos"
                            description="Esta solicitud todavía no tiene documentos."
                        />
                    )}

                    {!!data?.length && wasteRequest && (
                        <div className="flex flex-col gap-2">
                            {data.map((document) => {
                                const downloadUrl = documentUrl(wasteRequest.id, document.id);
                                const fileType = document.mimeType;
                                return (
                                    <div
                                        key={document.id}
                                        className="flex items-center gap-3 rounded-md border border-border px-3 py-2.5"
                                    >
                                        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                                            {isViewable(fileType) ? (
                                                <ImageIcon className="size-4" />
                                            ) : (
                                                <FileText className="size-4" />
                                            )}
                                        </span>
                                        <div className="flex min-w-0 flex-1 flex-col">
                                            <span className="line-clamp-2 text-[13px] text-foreground">
                                                {document.originalName}
                                            </span>
                                            <span className="text-xs text-muted-foreground">
                                                {portalDateTime.format(
                                                    new Date(document.uploadedAt),
                                                )}
                                            </span>
                                        </div>
                                        {isViewable(fileType) && (
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => setViewing(document)}
                                            >
                                                <Eye />
                                                Ver
                                            </Button>
                                        )}
                                        <Button variant="ghost" size="icon-sm" asChild>
                                            <a
                                                href={downloadUrl}
                                                target="_blank"
                                                rel="noreferrer"
                                                aria-label={`Descargar ${document.originalName}`}
                                            >
                                                <Download />
                                            </a>
                                        </Button>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            {wasteRequest && viewing && (
                <DocumentViewerDialog
                    open={!!viewing}
                    onOpenChange={(open) => !open && setViewing(null)}
                    documents={[
                        {
                            uri: documentUrl(wasteRequest.id, viewing.id),
                            fileName: viewing.originalName,
                            fileType: viewing.mimeType,
                        },
                    ]}
                />
            )}
        </>
    );
}
