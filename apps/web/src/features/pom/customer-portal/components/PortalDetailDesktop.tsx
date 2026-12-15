import { formatGeneratorList } from '@/components/waste/generators/generators-api';
import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { quoteTotalWithVat } from '@repo/shared';
import { WasteRequestOverdueBadge, WasteRequestStatusBadge } from '../../orders/components/waste-request-status-badge';
import { ChevronDown, ChevronLeft, Info } from 'lucide-react';
import { portalCurrency, portalDate, wasteSummary } from '../../../../lib/portal';
import { cn } from '../../../../lib/utils';
import { Button } from '../../../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../../components/ui/card';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Label } from '../../../../components/ui/label';
import { Textarea } from '../../../../components/ui/textarea';
import { PortalStatusRail } from './PortalStatusRail';
import { useOrganizationName } from '../../../../lib/organization-name';
import { statusPresentation, type PortalDetailViewProps } from '../lib/portal-status';
import { PortalServiceDetailsSections } from './PortalServiceDetailsSections';
import { PortalProgressSection } from './PortalProgressSection';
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

export function PortalDetailDesktop({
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
    const [quoteDetailOpen, setQuoteDetailOpen] = useState(false);

    const organizationName = useOrganizationName();
    const presentation = statusPresentation(wasteRequest, organizationName, terms);
    const awaitingResponse = wasteRequest.workflowState.category === 'QUOTED';
    const { quoteContract, others: otherDocuments } = splitQuoteContractDocuments(documents);

    function openRejectDialog() {
        setRejecting(true);
        setQuoteDetailOpen(true);
    }

    function closeQuoteDetail() {
        setRejecting(false);
        setReason('');
        setQuoteDetailOpen(false);
    }

    function handleQuoteDetailOpenChange(open: boolean) {
        setQuoteDetailOpen(open);
        if (!open) {
            setRejecting(false);
            setReason('');
        }
    }

    return (
        <div className="mx-auto flex w-full flex-col gap-4">
            <Link
                to="/portal"
                className="flex w-fit items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
                <ChevronLeft className="size-4" />
                Volver a mis solicitudes
            </Link>

            <div className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                    Solicitud
                </span>
                <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                        {wasteRequest.folio}
                    </h1>
                    <WasteRequestStatusBadge order={wasteRequest} audience="client" />
                    <WasteRequestOverdueBadge overdue={wasteRequest.overdue} requiresTransport={wasteRequest.requiresTransport} />
                </div>
                <p className="text-sm text-muted-foreground">
                    {wasteSummary(wasteRequest, terms)} · Radicada el{' '}
                    {portalDate.format(new Date(wasteRequest.submittedAt))}
                </p>
            </div>

            <Card>
                <CardHeader className="border-b border-border">
                    <div className="flex items-start gap-3">
                        <StatusIcon presentation={presentation} />
                        <div className="flex flex-1 flex-col gap-1 pt-0.5">
                            <CardTitle className="text-lg">{presentation.heading}</CardTitle>
                            <CardDescription className="text-[13px] leading-relaxed">
                                {presentation.description}
                            </CardDescription>
                        </div>
                    </div>
                    <div className="pt-4">
                        <PortalStatusRail
                            wasteRequest={wasteRequest}
                            documents={documents}
                            orientation="horizontal"
                            showProgress
                        />
                    </div>
                </CardHeader>

                <CardContent className="flex flex-col gap-6">
                    {wasteRequest.quotedValue !== null && (
                        <div className="flex flex-col gap-3 rounded-lg border border-primary/30 bg-primary/[0.04] p-4">
                            <div className="flex flex-wrap items-start justify-between gap-4">
                                <div className="flex flex-col gap-1">
                                    <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                                        {wasteRequest.quoteVatValue != null
                                            ? 'Valor cotizado (IVA incluido)'
                                            : 'Valor cotizado'}
                                    </span>
                                    <span className="text-3xl font-semibold tracking-tight text-foreground">
                                        {portalCurrency.format(
                                            quoteTotalWithVat(wasteRequest) ?? wasteRequest.quotedValue,
                                        )}
                                    </span>
                                    <p className="text-[13px] text-muted-foreground">
                                        {wasteRequest.paymentTerms === 'CREDITO'
                                            ? 'Pago a crédito · sujeto al estudio de crédito de tu empresa.'
                                            : 'Pago anticipado · Pago antes de la prestación del servicio.'}
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    {!!quoteRows.length && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setQuoteDetailOpen(true)}
                                        >
                                            <Info className="size-4" />
                                            Detalle de la cotización
                                        </Button>
                                    )}
                                    {awaitingResponse && (
                                        <>
                                            <OnlineButton
                                                size="lg"
                                                className="h-11 px-5"
                                                onClick={onAccept}
                                                disabled={responding || acceptBlockedNotice !== null}
                                            >
                                                Aceptar cotización
                                            </OnlineButton>
                                            <OnlineButton
                                                variant="destructive"
                                                size="lg"
                                                className="h-11 px-4"
                                                onClick={openRejectDialog}
                                                disabled={responding}
                                            >
                                                Rechazar
                                            </OnlineButton>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>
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
                            sectionVariant="inline"
                        />
                    )}

                    <PortalQuoteContractSection
                        wasteRequestId={wasteRequest.id}
                        documents={quoteContract}
                        awaitingResponse={awaitingResponse}
                        sectionVariant="inline"
                    />

                    {awaitingResponse && (
                        <PortalQuoteDocumentsSection
                            wasteRequestId={wasteRequest.id}
                            quoteDocuments={quoteDocuments}
                            uploadingKind={uploadingQuoteDocumentKind}
                            onUpload={onUploadQuoteDocument}
                            sectionVariant="inline"
                            scope="optional"
                        />
                    )}

                    {wasteRequest.quoteObservations && (
                        <Section
                            title="Nota de la cotización"
                            hint="Comentario de nuestro equipo comercial."
                            variant="inline"
                        >
                            <p className="text-sm leading-relaxed text-foreground">
                                {wasteRequest.quoteObservations}
                            </p>
                        </Section>
                    )}

                    <Section
                        title={terms.itemsTitle}
                        hint={terms.itemsDeclaredHint}
                        variant="inline"
                    >
                        <div className="flex flex-col gap-2 rounded-lg border border-border p-4">
                            {itemRows.map((row, index) => (
                                <Row
                                    key={index}
                                    label={row.label}
                                    value={row.value}
                                    emphasis="label"
                                />
                            ))}
                        </div>
                    </Section>

                    <Section
                        title={terms.pickupTitle}
                        hint={
                            wasteRequest.requiresTransport
                                ? `Dónde y cuándo recogemos tus ${terms.items}.`
                                : terms.wasteEnabled
                                  ? `Dónde y cuándo entregas tus ${terms.items} en planta.`
                                  : `Dónde y cuándo entregas tus ${terms.items}.`
                        }
                        variant="inline"
                    >
                        <div className="flex flex-col gap-2 rounded-lg border border-border p-4">
                            {pickupRows.map((row) => (
                                <Row key={row.label} label={row.label} value={row.value} />
                            ))}
                            {deliveryWindowsSlot}
                        </div>
                    </Section>

                    {wasteRequest.observations && (
                        <Section
                            title="Observaciones de la solicitud"
                            hint="Notas que registraste al crear la solicitud."
                            variant="inline"
                        >
                            <p className="text-sm leading-relaxed text-foreground">
                                {wasteRequest.observations}
                            </p>
                        </Section>
                    )}

                    <PortalProgressSection wasteRequest={wasteRequest} variant="inline" />

                    <PortalServiceDetailsSections
                        wasteRequest={wasteRequest}
                        serviceDetails={serviceDetails}
                        sectionVariant="inline"
                    />

                    <Section
                        title="Documentos"
                        hint="Soportes cargados y documentos generados en el proceso."
                        variant="inline"
                    >
                        {!otherDocuments.length && (
                            <p className="text-sm text-muted-foreground">
                                Sin documentos disponibles.
                            </p>
                        )}
                        {!!otherDocuments.length && (
                            <div className="grid grid-cols-2 gap-3">
                                {otherDocuments.map((doc) => (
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
                        <Section
                            title="Documentos de la organización"
                            hint="Archivos de referencia que publica tu empresa."
                            variant="inline"
                        >
                            <div className="grid grid-cols-2 gap-3">
                                {approvalDocuments.map((doc) => (
                                    <ExternalDocumentLink
                                        key={doc.label}
                                        label={doc.label}
                                        url={doc.url}
                                    />
                                ))}
                            </div>
                        </Section>
                    )}

                    <section className="flex flex-col gap-3 border-t border-border pt-6">
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex flex-col gap-0.5">
                                <h2 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                                    Solicitante
                                </h2>
                                <p className="text-xs text-muted-foreground">
                                    Datos de contacto de quien radicó la solicitud.
                                </p>
                            </div>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 gap-1 px-2 text-xs"
                                onClick={() => setRequesterOpen((open) => !open)}
                                aria-expanded={requesterOpen}
                            >
                                {requesterOpen ? 'Ocultar' : 'Ver datos'}
                                <ChevronDown
                                    className={cn(
                                        'size-4 transition-transform',
                                        requesterOpen && 'rotate-180',
                                    )}
                                />
                            </Button>
                        </div>
                        {requesterOpen && (
                            <div className="flex flex-col gap-2 rounded-lg border border-border p-4">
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
                                {terms.wasteEnabled && (
                                    <Row label="Generadores" value={formatGeneratorList(wasteRequest.generators)} />
                                )}
                            </div>
                        )}
                    </section>
                </CardContent>
            </Card>

            <ResponsiveDialog open={quoteDetailOpen} onOpenChange={handleQuoteDetailOpenChange}>
                <ResponsiveDialogContent className="sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle>
                            {rejecting ? 'Rechazar cotización' : 'Detalle de la cotización'}
                        </DialogTitle>
                        <DialogDescription>
                            Solicitud {wasteRequest.folio}
                            {rejecting
                                ? ' · Indica el motivo por el que rechazas la cotización.'
                                : ''}
                        </DialogDescription>
                    </DialogHeader>

                    {!!quoteRows.length && (
                        <div className="flex flex-col gap-2">
                            {quoteRows.map((row) => (
                                <Row key={row.label} label={row.label} value={row.value} />
                            ))}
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
                                rows={3}
                                required
                                placeholder="Cuéntanos por qué no aceptas la cotización"
                                className="bg-background"
                            />
                            <div className="flex flex-wrap justify-end gap-2">
                                <Button type="button" variant="ghost" onClick={closeQuoteDetail}>
                                    Cancelar
                                </Button>
                                <OnlineButton
                                    type="button"
                                    variant="destructive"
                                    disabled={!reason.trim() || responding}
                                    onClick={() => onReject(reason.trim(), closeQuoteDetail)}
                                >
                                    Confirmar rechazo
                                </OnlineButton>
                            </div>
                        </div>
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>
        </div>
    );
}
