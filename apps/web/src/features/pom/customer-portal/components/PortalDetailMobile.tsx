import { formatGeneratorList } from '@/components/waste/generators/generators-api';
import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { quoteTotalWithVat } from '@repo/shared';
import { WasteRequestOverdueBadge, WasteRequestStatusBadge } from '../../orders/components/waste-request-status-badge';
import { ChevronDown, ChevronLeft } from 'lucide-react';
import { portalCurrency } from '../../../../lib/portal';
import { cn } from '../../../../lib/utils';
import { Button } from '../../../../components/ui/button';
import { Card, CardContent } from '../../../../components/ui/card';
import { Label } from '../../../../components/ui/label';
import { Textarea } from '../../../../components/ui/textarea';
import { PortalStatusRail } from './PortalStatusRail';
import { PortalServiceDetailsSections } from './PortalServiceDetailsSections';
import { PortalProgressSection } from './PortalProgressSection';
import { useOrganizationName } from '../../../../lib/organization-name';
import { statusPresentation, type PortalDetailViewProps } from '../lib/portal-status';
import { PortalQuoteDocumentsSection } from './PortalQuoteDocumentsSection';
import { PortalQuoteContractSection } from './PortalQuoteContractSection';
import { splitQuoteContractDocuments } from '../lib/portal-quote-contract';
import {
    AcceptBlockedNotice,
    DocumentLink,
    ExternalDocumentLink,
    Row,
    Section,
    StatusIcon,
} from './PortalDetailParts';
import { OnlineButton } from '@/components/OnlineButton';
import { usePortalTerms } from '../lib/portal-terms';

export function PortalDetailMobile({
    wasteRequest,
    serviceDetails,
    documents,
    approvalDocuments,
    itemRows,
    pickupRows,
    deliveryWindowsSlot,
    quoteRows,
    quoteDocuments,
    uploadingQuoteDocumentKind,
    onUploadQuoteDocument,
    acceptBlockedNotice,
    responding,
    onAccept,
    onReject,
}: PortalDetailViewProps) {
    const terms = usePortalTerms();
    const [rejecting, setRejecting] = useState(false);
    const [reason, setReason] = useState('');
    const [requesterOpen, setRequesterOpen] = useState(false);

    const organizationName = useOrganizationName();
    const presentation = statusPresentation(wasteRequest, organizationName, terms);
    const awaitingResponse = wasteRequest.status === 'COTIZADA';
    const { quoteContract, others: otherDocuments } = splitQuoteContractDocuments(documents);

    return (
        <div className="mx-auto flex w-full max-w-2xl flex-col">
            <div className={cn('flex flex-col gap-3.5', awaitingResponse && 'pb-28')}>
                <Link
                    to="/portal"
                    className="flex w-fit items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                    <ChevronLeft className="size-4" />
                    Volver a mis solicitudes
                </Link>

                <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-col gap-0.5">
                        <span className="text-xs text-muted-foreground">Solicitud</span>
                        <span className="font-mono text-sm font-medium text-foreground">
                            {wasteRequest.folio}
                        </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <WasteRequestStatusBadge
                            status={wasteRequest.status}
                            pendienteDeProgramacion={wasteRequest.pendienteDeProgramacion}
                        />
                        <WasteRequestOverdueBadge overdue={wasteRequest.overdue} requiresTransport={wasteRequest.requiresTransport} />
                    </div>
                </div>

                <Card className="rounded-lg">
                    <CardContent className="flex flex-col gap-4">
                        <div className="flex items-start gap-3">
                            <StatusIcon presentation={presentation} />
                            <div className="flex flex-col gap-0.5 pt-0.5">
                                <p className="text-[15px] font-medium text-foreground">
                                    {presentation.heading}
                                </p>
                                <p className="text-[13px] text-muted-foreground">
                                    {presentation.description}
                                </p>
                            </div>
                        </div>
                        <PortalStatusRail wasteRequest={wasteRequest} documents={documents} />
                    </CardContent>
                </Card>

                {wasteRequest.quotedValue !== null && (
                    <Card className="rounded-lg">
                        <CardContent className="flex flex-col gap-3">
                            <div className="flex flex-col gap-0.5">
                                <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                                    {wasteRequest.quoteVatValue != null
                                        ? 'Valor cotizado (IVA incluido)'
                                        : 'Valor cotizado'}
                                </span>
                                <span className="text-3xl font-semibold tracking-tight text-foreground">
                                    {portalCurrency.format(
                                        quoteTotalWithVat(wasteRequest) ?? wasteRequest.quotedValue,
                                    )}
                                </span>
                            </div>
                            <div className="flex flex-col gap-2 border-t border-border pt-2.5 text-[13px]">
                                {quoteRows.map((row) => (
                                    <Row key={row.label} label={row.label} value={row.value} />
                                ))}
                            </div>
                            {wasteRequest.quoteObservations && (
                                <p className="rounded-md bg-muted px-3 py-2.5 text-[13px] text-muted-foreground">
                                    {wasteRequest.quoteObservations}
                                </p>
                            )}
                        </CardContent>
                    </Card>
                )}

                {awaitingResponse && acceptBlockedNotice && (
                    <AcceptBlockedNotice message={acceptBlockedNotice} />
                )}

                {awaitingResponse && (
                    <PortalQuoteDocumentsSection
                        wasteRequestId={wasteRequest.id}
                        quoteDocuments={quoteDocuments}
                        uploadingKind={uploadingQuoteDocumentKind}
                        onUpload={onUploadQuoteDocument}
                    />
                )}

                <PortalQuoteContractSection
                    wasteRequestId={wasteRequest.id}
                    documents={quoteContract}
                    awaitingResponse={awaitingResponse}
                />

                {awaitingResponse && (
                    <PortalQuoteDocumentsSection
                        wasteRequestId={wasteRequest.id}
                        quoteDocuments={quoteDocuments}
                        uploadingKind={uploadingQuoteDocumentKind}
                        onUpload={onUploadQuoteDocument}
                        scope="optional"
                    />
                )}

                <PortalProgressSection wasteRequest={wasteRequest} />
                <PortalServiceDetailsSections wasteRequest={wasteRequest} serviceDetails={serviceDetails} />

                <Section title={terms.itemsTitle}>
                    {itemRows.map((row, index) => (
                        <Row key={index} label={row.label} value={row.value} emphasis="label" />
                    ))}
                </Section>

                <Section title="Recolección">
                    {pickupRows.map((row) => (
                        <Row key={row.label} label={row.label} value={row.value} />
                    ))}
                    {deliveryWindowsSlot}
                </Section>

                {wasteRequest.observations && (
                    <Section title="Observaciones">
                        <p className="text-sm text-foreground">{wasteRequest.observations}</p>
                    </Section>
                )}

                <Section title="Documentos">
                    {!otherDocuments.length && (
                        <p className="text-sm text-muted-foreground">Sin documentos disponibles.</p>
                    )}
                    {otherDocuments.map((doc) => (
                        <DocumentLink key={doc.id} wasteRequestId={wasteRequest.id} document={doc} />
                    ))}
                </Section>

                {!!approvalDocuments?.length && (
                    <Section title="Documentos de la organización">
                        {approvalDocuments.map((doc) => (
                            <ExternalDocumentLink key={doc.label} label={doc.label} url={doc.url} />
                        ))}
                    </Section>
                )}

                <button
                    type="button"
                    onClick={() => setRequesterOpen((open) => !open)}
                    className="flex items-center justify-between gap-3 rounded-lg bg-card px-4 py-3 text-[13px] text-muted-foreground ring-1 ring-foreground/10 transition-colors hover:bg-muted/50"
                >
                    Datos del solicitante
                    <ChevronDown
                        className={cn('size-4 shrink-0 transition-transform', requesterOpen && 'rotate-180')}
                    />
                </button>

                {requesterOpen && (
                    <Section title="Solicitante">
                        <Row label="Nombre" value={wasteRequest.requesterName} />
                        <Row label="Documento" value={wasteRequest.requesterDocumentNumber} />
                        <Row label="Correo" value={wasteRequest.requesterEmail} />
                        <Row label="Teléfono" value={wasteRequest.requesterPhone} />
                        <Row label="Representante legal" value={wasteRequest.legalRepresentative ?? '—'} />
                        <Row
                            label="Cédula del representante"
                            value={
                                wasteRequest.legalRepresentativeDocument
                                    ? `${wasteRequest.legalRepresentativeDocument}${wasteRequest.legalRepresentativeDocumentPlace ? ` de ${wasteRequest.legalRepresentativeDocumentPlace}` : ''}`
                                    : '—'
                            }
                        />
                        <Row label="Generadores" value={formatGeneratorList(wasteRequest.generators)} />
                    </Section>
                )}
            </div>

            {awaitingResponse && (
                <div className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-background px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
                    {!rejecting && (
                        <div className="flex gap-2">
                            <OnlineButton
                                size="lg"
                                className="h-11 flex-1"
                                onClick={onAccept}
                                disabled={responding || acceptBlockedNotice !== null}
                            >
                                Aceptar cotización
                            </OnlineButton>
                            <OnlineButton
                                variant="destructive"
                                size="lg"
                                className="h-11 px-4"
                                onClick={() => setRejecting(true)}
                                disabled={responding}
                            >
                                Rechazar
                            </OnlineButton>
                        </div>
                    )}
                    {rejecting && (
                        <div className="flex flex-col gap-2">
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
                                <OnlineButton
                                    variant="destructive"
                                    disabled={!reason.trim() || responding}
                                    onClick={() =>
                                        onReject(reason.trim(), () => {
                                            setRejecting(false);
                                            setReason('');
                                        })
                                    }
                                >
                                    Confirmar rechazo
                                </OnlineButton>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
