import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PublicQuote, WasteRequestDocument } from '@repo/shared';
import { WasteRequestStatusBadge } from '../components/waste-request-status-badge';
import {
    AlertCircle,
    CheckCircle2,
    Eye,
    FileCheck2,
    FileSignature,
    FileUp,
    Download,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { portalCurrency, portalDate } from '../lib/portal';
import { useApplyBrandingValue } from '../lib/org-branding';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Skeleton } from '../components/ui/skeleton';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Separator } from '../components/ui/separator';
import { DocumentViewerDialog } from '../components/DocumentViewerDialogLazy';
import { PublicQuoteRespondDialog } from '../components/quote/PublicQuoteRespondDialog';

export const Route = createFileRoute('/cotizacion/$token')({
    component: PublicQuotePage,
});

function documentDownloadUrl(token: string, documentId: string): string {
    return `${import.meta.env.VITE_API_URL}/api/public/quotes/${token}/documents/${documentId}`;
}

function QuoteDocumentUploader({
    token,
    quote,
    onUploaded,
    onView,
}: {
    token: string;
    quote: PublicQuote;
    onUploaded: () => void;
    onView: (documentId: string) => void;
}) {
    const [pendingCode, setPendingCode] = useState<string | null>(null);

    const upload = useMutation({
        mutationFn: ({ documentKind, file }: { documentKind: string; file: File }) => {
            const formData = new FormData();
            formData.append('documentKind', documentKind);
            formData.append('file', file);
            return apiClient.postForm<WasteRequestDocument>(
                `/api/public/quotes/${token}/documents`,
                formData,
            );
        },
        onMutate: ({ documentKind }) => setPendingCode(documentKind),
        onError: (error) =>
            toast.error((error as ApiError).message ?? 'No se pudo cargar el documento.'),
        onSuccess: () => onUploaded(),
        onSettled: () => setPendingCode(null),
    });

    const hasRequired = quote.quoteDocumentCatalog.length > 0;
    const hasOptional = quote.optionalDocumentCatalog.length > 0;
    if (!hasRequired && !hasOptional) return null;

    const uploadedByCode = new Map(
        [...quote.uploadedQuoteDocuments, ...quote.uploadedOptionalDocuments].map((doc) => [
            doc.documentKind,
            doc,
        ]),
    );

    const renderDocRow = (doc: { code: string; name: string; templateUrl: string | null }, uploadLabel: string) => {
        const uploaded = uploadedByCode.get(doc.code);
        const inputId = `quote-doc-${doc.code}`;
        return (
            <div
                key={doc.code}
                className={`flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between ${
                    uploaded ? 'border-primary/30 bg-primary/5' : 'border-border'
                }`}
            >
                <div className="flex min-w-0 items-center gap-3">
                    <div
                        className={`flex size-9 shrink-0 items-center justify-center rounded-md ${
                            uploaded ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'
                        }`}
                    >
                        {uploaded ? <FileCheck2 className="size-4" /> : <FileUp className="size-4" />}
                    </div>
                    <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="text-sm font-medium text-foreground sm:truncate">{doc.name}</span>
                        {uploaded && (
                            <button
                                type="button"
                                onClick={() => onView(uploaded.id)}
                                className="inline-flex min-w-0 items-center gap-1 text-left text-xs font-medium text-primary underline-offset-2 hover:underline"
                            >
                                <Eye className="size-3 shrink-0" />
                                <span className="truncate">{uploaded.name}</span>
                            </button>
                        )}
                    </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {doc.templateUrl && (
                        <Button asChild variant="outline" size="sm">
                            <a href={doc.templateUrl} target="_blank" rel="noreferrer">
                                <Download />
                                Descargar
                            </a>
                        </Button>
                    )}
                    <Button asChild variant={uploaded ? 'outline' : 'default'} size="sm" disabled={upload.isPending}>
                        <label htmlFor={inputId} className="cursor-pointer">
                            <FileUp />
                            {pendingCode === doc.code ? 'Cargando…' : uploaded ? 'Reemplazar' : uploadLabel}
                            <input
                                id={inputId}
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx"
                                className="hidden"
                                disabled={upload.isPending}
                                onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    if (file) upload.mutate({ documentKind: doc.code, file });
                                }}
                            />
                        </label>
                    </Button>
                </div>
            </div>
        );
    };

    return (
        <>
            {hasRequired && (
                <>
                    <Separator className="lg:hidden" />
                    <div className="flex flex-col gap-3">
                        <p className="text-xs uppercase text-muted-foreground">
                            Documentos para autorizar
                        </p>
                        <p className="text-sm text-muted-foreground">
                            Descarga el documento, fírmalo y cárgalo aquí para reemplazarlo por la versión firmada.
                        </p>
                        {quote.quoteDocumentCatalog.map((doc) => renderDocRow(doc, 'Cargar firmado'))}
                    </div>
                </>
            )}
            {hasOptional && (
                <>
                    <Separator className={hasRequired ? undefined : 'lg:hidden'} />
                    <div className="flex flex-col gap-3">
                        <p className="text-xs uppercase text-muted-foreground">
                            Documentos adicionales
                        </p>
                        {quote.optionalDocumentCatalog.map((doc) => renderDocRow(doc, 'Cargar'))}
                    </div>
                </>
            )}
        </>
    );
}

function PublicQuotePage() {
    const { token } = Route.useParams();
    const queryClient = useQueryClient();
    const queryKey = ['public-quote', token] as const;

    const quote = useQuery({
        queryKey,
        queryFn: () => apiClient.get<PublicQuote>(`/api/public/quotes/${token}`),
        retry: false,
    });

    useApplyBrandingValue(quote.data?.branding);

    const [viewingDocumentId, setViewingDocumentId] = useState<string | null>(null);
    const [decisionDialog, setDecisionDialog] = useState<'ACEPTADA_CLIENTE' | 'RECHAZADA_CLIENTE' | null>(null);

    const viewableDocuments = quote.data
        ? [
              ...quote.data.documents,
              ...quote.data.uploadedQuoteDocuments,
              ...quote.data.uploadedOptionalDocuments,
              ...quote.data.signableDocuments,
          ]
        : [];
    const viewingDocument = viewableDocuments.find((doc) => doc.id === viewingDocumentId) ?? null;
    const canRespond = quote.data?.status === 'COTIZADA' && !quote.data.respondedAt;
    const missingQuoteDocumentCodes = quote.data?.missingQuoteDocumentCodes ?? [];
    const canAccept = canRespond && missingQuoteDocumentCodes.length === 0;

    return (
        <div className="flex min-h-svh flex-col items-center bg-background px-4 py-8 sm:py-12">
            <div className="flex w-full max-w-4xl flex-col gap-6">
                <div className="flex flex-col items-center gap-2 text-center">
                    <img
                        src={quote.data?.branding.logoUrl || '/Logo.webp'}
                        width={320}
                        height={213}
                        alt={quote.data?.organizationName ?? 'OPERATIONS 360'}
                        className="h-16 w-auto object-contain"
                    />
                    {quote.data && (
                        <p className="text-sm text-muted-foreground">{quote.data.organizationName}</p>
                    )}
                </div>

                {quote.isPending && <Skeleton className="h-64 w-full" />}

                {quote.isError && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(quote.error as ApiError).message ??
                                'No pudimos abrir esta cotización. Verifica el enlace que te compartieron.'}
                        </AlertDescription>
                    </Alert>
                )}

                {quote.data && (
                    <Card>
                        <CardHeader className="flex flex-row items-start justify-between gap-4">
                            <div>
                                <CardTitle>Cotización {quote.data.folio}</CardTitle>
                                <p className="text-sm text-muted-foreground">
                                    Enlace válido hasta el {portalDate.format(new Date(quote.data.expiresAt))}
                                </p>
                            </div>
                            <WasteRequestStatusBadge
                                status={quote.data.status}
                                pendienteDeProgramacion={quote.data.pendienteDeProgramacion}
                                clientId={quote.data.clientId}
                                carteraCheckFailed={quote.data.carteraCheckFailed}
                            />
                        </CardHeader>
                        <CardContent className="grid gap-6 lg:grid-cols-2 lg:gap-10">
                            <div className="flex min-w-0 flex-col gap-4">
                            {quote.data.quotedValue !== null && (
                                <div>
                                    <p className="text-xs uppercase text-muted-foreground">Valor cotizado</p>
                                    <p className="text-2xl font-semibold text-foreground">
                                        {portalCurrency.format(quote.data.quotedValue)}
                                    </p>
                                </div>
                            )}
                            {quote.data.quoteObservations && (
                                <p className="text-sm text-muted-foreground">{quote.data.quoteObservations}</p>
                            )}

                            {quote.data.documents.length > 0 && (
                                <>
                                    <Separator />
                                    <div className="flex flex-col gap-2">
                                        <p className="text-xs uppercase text-muted-foreground">Documentos</p>
                                        {quote.data.documents.map((doc) => (
                                            <button
                                                key={doc.id}
                                                type="button"
                                                onClick={() => setViewingDocumentId(doc.id)}
                                                className="inline-flex items-center gap-1.5 text-left text-sm font-medium text-primary underline-offset-2 hover:underline"
                                            >
                                                <Eye className="size-3.5 shrink-0" />
                                                {doc.name}
                                            </button>
                                        ))}
                                    </div>
                                </>
                            )}

                            {quote.data.signableDocuments.length > 0 && (
                                <>
                                    <Separator />
                                    <div className="flex flex-col gap-2">
                                        <p className="text-xs uppercase text-muted-foreground">
                                            Documentos para firmar
                                        </p>
                                        {quote.data.signableDocuments.map((doc) => (
                                            <a
                                                key={doc.id}
                                                href={documentDownloadUrl(token, doc.id)}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1.5 text-left text-sm font-medium text-primary underline-offset-2 hover:underline"
                                            >
                                                <FileSignature className="size-3.5 shrink-0" />
                                                {doc.name}
                                            </a>
                                        ))}
                                    </div>
                                </>
                            )}

                            </div>
                            <div className="flex min-w-0 flex-col gap-4">
                            {canRespond && (
                                <QuoteDocumentUploader
                                    token={token}
                                    quote={quote.data}
                                    onUploaded={() => void queryClient.invalidateQueries({ queryKey })}
                                    onView={setViewingDocumentId}
                                />
                            )}

                            <Separator />

                            {canRespond && missingQuoteDocumentCodes.length > 0 && (
                                <Alert variant="warning">
                                    <AlertCircle />
                                    <AlertDescription>
                                        Carga todos los documentos requeridos para poder autorizar la
                                        cotización. Aún puedes rechazarla sin cargarlos.
                                    </AlertDescription>
                                </Alert>
                            )}

                            {canRespond && (
                                <div className="flex flex-col gap-2 sm:flex-row">
                                    <Button
                                        disabled={!canAccept}
                                        onClick={() => setDecisionDialog('ACEPTADA_CLIENTE')}
                                    >
                                        Aceptar cotización
                                    </Button>
                                    <Button
                                        variant="outline"
                                        onClick={() => setDecisionDialog('RECHAZADA_CLIENTE')}
                                    >
                                        Rechazar
                                    </Button>
                                </div>
                            )}

                            {!canRespond && quote.data.respondedAt && (
                                <Alert>
                                    <CheckCircle2 />
                                    <AlertDescription>
                                        Ya registraste tu respuesta a esta cotización el{' '}
                                        {portalDate.format(new Date(quote.data.respondedAt))}.
                                    </AlertDescription>
                                </Alert>
                            )}

                            {!canRespond && !quote.data.respondedAt && (
                                <Alert>
                                    <AlertCircle />
                                    <AlertDescription>
                                        Esta cotización ya no está disponible para responder.
                                    </AlertDescription>
                                </Alert>
                            )}
                            </div>
                        </CardContent>
                    </Card>
                )}
            </div>

            <DocumentViewerDialog
                open={viewingDocument !== null}
                onOpenChange={(open) => !open && setViewingDocumentId(null)}
                documents={
                    viewingDocument
                        ? [
                              {
                                  uri: documentDownloadUrl(token, viewingDocument.id),
                                  fileType: viewingDocument.mimeType,
                                  fileName: viewingDocument.name,
                              },
                          ]
                        : []
                }
            />

            {decisionDialog && quote.data && (
                <PublicQuoteRespondDialog
                    open
                    onOpenChange={(open) => !open && setDecisionDialog(null)}
                    token={token}
                    decision={decisionDialog}
                    folio={quote.data.folio}
                    onSuccess={() => {
                        setDecisionDialog(null);
                        void queryClient.invalidateQueries({ queryKey });
                    }}
                />
            )}
        </div>
    );
}
