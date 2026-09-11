import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { PublicQuote } from '@repo/shared';
import { WASTE_REQUEST_STATUS_LABEL, WASTE_REQUEST_STATUS_VARIANT } from '@repo/shared';
import { AlertCircle, CheckCircle2, Eye } from 'lucide-react';
import { apiClient, ApiError } from '../lib/api-client';
import { portalCurrency, portalDate } from '../lib/portal';
import { useApplyBrandingValue } from '../lib/org-branding';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Skeleton } from '../components/ui/skeleton';
import { Badge } from '../components/ui/badge';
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

    const viewingDocument = quote.data?.documents.find((doc) => doc.id === viewingDocumentId) ?? null;
    const canDecide = quote.data?.status === 'COTIZADA' && !quote.data.respondedAt;

    return (
        <div className="flex min-h-svh flex-col items-center bg-background px-4 py-8 sm:py-12">
            <div className="flex w-full max-w-xl flex-col gap-6">
                <div className="flex flex-col items-center gap-2 text-center">
                    <img
                        src={quote.data?.branding.logoUrl || '/Logo-bioger.webp'}
                        width={390}
                        height={410}
                        alt={quote.data?.organizationName ?? 'BIOGER 360'}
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
                            <Badge variant={WASTE_REQUEST_STATUS_VARIANT[quote.data.status]}>
                                {WASTE_REQUEST_STATUS_LABEL[quote.data.status]}
                            </Badge>
                        </CardHeader>
                        <CardContent className="flex flex-col gap-4">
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

                            <Separator />

                            {canDecide && (
                                <div className="flex gap-2">
                                    <Button onClick={() => setDecisionDialog('ACEPTADA_CLIENTE')}>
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

                            {!canDecide && quote.data.respondedAt && (
                                <Alert>
                                    <CheckCircle2 />
                                    <AlertDescription>
                                        Ya registraste tu respuesta a esta cotización el{' '}
                                        {portalDate.format(new Date(quote.data.respondedAt))}.
                                    </AlertDescription>
                                </Alert>
                            )}

                            {!canDecide && !quote.data.respondedAt && (
                                <Alert>
                                    <AlertCircle />
                                    <AlertDescription>
                                        Esta cotización ya no está disponible para responder.
                                    </AlertDescription>
                                </Alert>
                            )}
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
