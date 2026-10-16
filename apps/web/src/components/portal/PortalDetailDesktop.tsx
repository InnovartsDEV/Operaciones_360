import { useState } from 'react';
import { WasteRequestStatusBadge } from '../waste-request-status-badge';
import { ChevronDown } from 'lucide-react';
import { portalCurrency, portalDate, requestsSummaryLine, showsRail } from '../../lib/portal';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { PortalRequestBrowser } from './PortalRequestBrowser';
import { PortalStatusRail } from './PortalStatusRail';
import { statusPresentation, type PortalDetailViewProps } from '../../lib/portal-status';
import { PortalQuoteDocumentsSection } from './PortalQuoteDocumentsSection';
import { DocumentLink, ExternalDocumentLink, Row, Section, StatusIcon } from './PortalDetailParts';

export function PortalDetailDesktop({
    wasteRequest,
    requests,
    wasteTypeNames,
    documents,
    approvalDocuments,
    itemRows,
    pickupRows,
    quoteRows,
    quoteDocuments,
    uploadingQuoteDocumentKind,
    onUploadQuoteDocument,
    acceptBlockedNotice,
    responding,
    onAccept,
    onReject,
}: PortalDetailViewProps) {
    const [rejecting, setRejecting] = useState(false);
    const [reason, setReason] = useState('');
    const [requesterOpen, setRequesterOpen] = useState(false);

    const presentation = statusPresentation(wasteRequest);
    const awaitingResponse = wasteRequest.status === 'COTIZADA';

    return (
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-3.5">
            <div className="grid grid-cols-[340px_minmax(0,1fr)] items-start gap-6">
                <aside className="flex flex-col gap-3.5">
                    <div className="flex flex-col gap-0.5">
                        <h1 className="text-2xl font-semibold text-foreground">Mis solicitudes</h1>
                        <p className="text-sm text-muted-foreground">{requestsSummaryLine(requests)}</p>
                    </div>
                    <PortalRequestBrowser
                        requests={requests}
                        wasteTypeNames={wasteTypeNames}
                        activeId={wasteRequest.id}
                    />
                </aside>

                <div className="flex flex-col gap-3.5">
                    <Card className="rounded-lg">
                        <CardContent className="flex items-start justify-between gap-4">
                            <div className="flex items-start gap-3">
                                <StatusIcon presentation={presentation} />
                                <div className="flex flex-col gap-0.5 pt-0.5">
                                    <p className="text-[15px] font-medium text-foreground">
                                        {presentation.heading}
                                    </p>
                                    <p className="text-[13px] text-muted-foreground">
                                        {presentation.description} Solicitud {wasteRequest.folio} ·{' '}
                                        {portalDate.format(new Date(wasteRequest.submittedAt))}
                                    </p>
                                </div>
                            </div>
                            <WasteRequestStatusBadge
                                status={wasteRequest.status}
                                pendienteDeProgramacion={wasteRequest.pendienteDeProgramacion}
                            />
                        </CardContent>
                    </Card>

                    {showsRail(wasteRequest) && (
                        <Card className="rounded-lg">
                            <CardContent className="px-6">
                                <PortalStatusRail wasteRequest={wasteRequest} />
                            </CardContent>
                        </Card>
                    )}

                    {wasteRequest.quotedValue !== null && (
                        <Card className="rounded-lg">
                            <CardContent className="flex items-end justify-between gap-6">
                                <div className="flex flex-col gap-2.5">
                                    <div className="flex flex-col gap-0.5">
                                        <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                                            Valor cotizado
                                        </span>
                                        <span className="text-3xl font-semibold tracking-tight text-foreground">
                                            {portalCurrency.format(wasteRequest.quotedValue)}
                                        </span>
                                    </div>
                                    <div className="flex gap-5 text-[13px]">
                                        {quoteRows.map((row) => (
                                            <span key={row.label} className="flex items-baseline gap-1.5">
                                                <span className="text-muted-foreground">{row.label}</span>
                                                <span className="font-medium text-foreground">
                                                    {row.value}
                                                </span>
                                            </span>
                                        ))}
                                    </div>
                                </div>

                                {awaitingResponse && !rejecting && (
                                    <div className="flex gap-2">
                                        <Button
                                            size="lg"
                                            className="h-11 px-5"
                                            onClick={onAccept}
                                            disabled={responding || acceptBlockedNotice !== null}
                                        >
                                            Aceptar cotización
                                        </Button>
                                        <Button
                                            variant="outline"
                                            size="lg"
                                            className="h-11 px-4"
                                            onClick={() => setRejecting(true)}
                                            disabled={responding}
                                        >
                                            Rechazar
                                        </Button>
                                    </div>
                                )}

                                {awaitingResponse && rejecting && (
                                    <div className="flex w-80 flex-col gap-2">
                                        <Label htmlFor="reject-reason">Motivo del rechazo</Label>
                                        <Textarea
                                            id="reject-reason"
                                            value={reason}
                                            onChange={(e) => setReason(e.target.value)}
                                            maxLength={500}
                                            rows={2}
                                            required
                                            placeholder="Cuéntanos por qué no aceptas la cotización"
                                            className="bg-background"
                                        />
                                        <div className="flex flex-wrap justify-end gap-2">
                                            <Button
                                                variant="ghost"
                                                onClick={() => {
                                                    setRejecting(false);
                                                    setReason('');
                                                }}
                                            >
                                                Cancelar
                                            </Button>
                                            <Button
                                                variant="destructive"
                                                disabled={!reason.trim() || responding}
                                                onClick={() => onReject(reason.trim())}
                                            >
                                                Confirmar rechazo
                                            </Button>
                                        </div>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    )}

                    {awaitingResponse && acceptBlockedNotice && (
                        <p className="rounded-lg bg-secondary/15 px-4 py-3 text-[13px] text-amber-700 dark:text-amber-400">
                            {acceptBlockedNotice}
                        </p>
                    )}

                    {awaitingResponse && (
                        <PortalQuoteDocumentsSection
                            wasteRequestId={wasteRequest.id}
                            quoteDocuments={quoteDocuments}
                            uploadingKind={uploadingQuoteDocumentKind}
                            onUpload={onUploadQuoteDocument}
                        />
                    )}

                    {wasteRequest.quoteObservations && (
                        <p className="rounded-lg bg-muted px-4 py-3 text-[13px] text-muted-foreground">
                            {wasteRequest.quoteObservations}
                        </p>
                    )}

                    <div className="grid grid-cols-2 gap-3.5">
                        <Section title="Residuos">
                            {itemRows.map((row, index) => (
                                <Row
                                    key={index}
                                    label={row.label}
                                    value={row.value}
                                    emphasis="label"
                                />
                            ))}
                        </Section>

                        <Section title="Recolección">
                            {pickupRows.map((row) => (
                                <Row key={row.label} label={row.label} value={row.value} />
                            ))}
                        </Section>
                    </div>

                    {wasteRequest.observations && (
                        <Section title="Observaciones">
                            <p className="text-sm text-foreground">{wasteRequest.observations}</p>
                        </Section>
                    )}

                    <Section title="Documentos">
                        {!documents?.length && (
                            <p className="text-sm text-muted-foreground">Sin documentos disponibles.</p>
                        )}
                        {!!documents?.length && (
                            <div className="grid grid-cols-2 gap-2">
                                {documents.map((doc) => (
                                    <DocumentLink
                                        key={doc.id}
                                        wasteRequestId={wasteRequest.id}
                                        document={doc}
                                    />
                                ))}
                            </div>
                        )}
                    </Section>

                    {!!approvalDocuments?.length && (
                        <Section title="Documentos de la organización">
                            <div className="grid grid-cols-2 gap-2">
                                {approvalDocuments.map((doc) => (
                                    <ExternalDocumentLink key={doc.label} label={doc.label} url={doc.url} />
                                ))}
                            </div>
                        </Section>
                    )}

                    <button
                        type="button"
                        onClick={() => setRequesterOpen((open) => !open)}
                        className="flex items-center justify-between gap-3 rounded-lg bg-card px-4 py-3 text-[13px] text-muted-foreground ring-1 ring-foreground/10 transition-colors hover:bg-muted/50"
                    >
                        Datos del solicitante
                        <ChevronDown
                            className={cn(
                                'size-4 shrink-0 transition-transform',
                                requesterOpen && 'rotate-180',
                            )}
                        />
                    </button>

                    {requesterOpen && (
                        <Section title="Solicitante">
                            <Row label="Nombre" value={wasteRequest.requesterName} />
                            <Row label="Documento" value={wasteRequest.requesterDocumentNumber} />
                            <Row label="Correo" value={wasteRequest.requesterEmail} />
                            <Row label="Teléfono" value={wasteRequest.requesterPhone} />
                        </Section>
                    )}
                </div>
            </div>
        </div>
    );
}
