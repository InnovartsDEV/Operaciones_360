import { formatDateTime } from '@/lib/date-time';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { formatGeneratorList } from '@/components/waste/generators/generators-api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { NIT_DOCUMENT_TYPE_CODE, CLIENT_CREDIT_STUDY_STATUS_LABEL, type Client, canChangeWasteRequestStatus, canReopenWasteRequest, isWasteRequestInProgress, type CarteraDecision, type Member, type WasteRequest, type WasteRequestStatus, type WasteRequestDocument, quoteTotalWithVat, formatVatRate } from '@repo/shared';
import { Truck, CheckCircle2, Trash2, CalendarCheck, Eye, Pencil, UserRound, User, Package, Wallet, CalendarClock, MessageSquare, AlertTriangle, History, FileText, type LucideIcon, RefreshCw, Settings2, MoreHorizontal, ShieldCheck, XCircle, DollarSign } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { useHasModule, usePermissions } from '../../../../lib/permissions';
import { WASTE_REQUEST_CATALOG_CODES, useParametersForType } from '../../../../lib/waste-request-catalogs';
import { useAxleConfigurations } from '../../../../lib/axle-configurations';
import { DocumentViewerDialog } from '../../../../components/DocumentViewerDialogLazy';
import { WasteRequestDocumentsPanel } from '../components/WasteRequestDocumentsPanel';
import { wasteRequestsQueryKey } from '../../../../lib/order-query-keys';
import { WasteRequestStatusForm } from '../components/WasteRequestStatusForm';
import { WasteRequestCarteraDecisionForm } from '../components/WasteRequestCarteraDecisionForm';
import { WasteRequestQuoteForm } from '../components/WasteRequestQuoteForm';
import { WasteRequestScheduleForm } from '../components/WasteRequestScheduleForm';
import { WasteRequestVehiclesSection } from '../components/WasteRequestVehiclesSection';
import { WasteRequestProgressSection } from '../components/WasteRequestProgressSection';
import { WasteRequestDeliveryProposalsSection } from '../components/WasteRequestDeliveryProposalsSection';
import { WasteRequestEditForm } from '../components/WasteRequestEditForm';
import { WasteRequestAssigneeForm } from '../components/WasteRequestAssigneeForm';
import { Button } from '../../../../components/ui/button';
import { Badge } from '../../../../components/ui/badge';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { fadeUp } from '../../../../lib/motion';
import { formatDateOnly } from '../../../../lib/date-only';
import { DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Tabs, TabsContent } from '../../../../components/ui/tabs';
import { PagedTabsList } from '../../../../components/PagedTabsList';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '../../../../components/ui/dropdown-menu';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../../../../components/ui/alert-dialog';
import { WasteRequestStatusBadge } from '../components/waste-request-status-badge';
import { CARTERA_FROZEN_STATUSES, carteraDateTimeFormatter, currencyFormatter } from '../lib/orders-list';
import { WasteRequestFlags } from './WasteRequestsTable';

export function WasteRequestDetail({
    wasteRequestId,
    openQuoteOnMount = false,
    onDeleted,
}: {
    wasteRequestId: string;
    openQuoteOnMount?: boolean;
    onDeleted: () => void;
}) {
    const { can, role, memberId } = usePermissions();
    const quotesEnabled = useHasModule('QUOTES');
    const queryClient = useQueryClient();
    const [showStatusForm, setShowStatusForm] = useState(false);
    const [statusPreset, setStatusPreset] = useState<WasteRequestStatus | undefined>(undefined);
    const [showQuoteForm, setShowQuoteForm] = useState(openQuoteOnMount);
    const [quoteReviewing, setQuoteReviewing] = useState(false);
    const [showScheduleForm, setShowScheduleForm] = useState(false);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [carteraDecision, setCarteraDecision] = useState<CarteraDecision['decision'] | null>(
        null,
    );
    const [editMode, setEditMode] = useState(false);
    const [showAssigneeForm, setShowAssigneeForm] = useState(false);
    const [activeDetailTab, setActiveDetailTab] = useState('solicitante');

    const { data: wasteRequest } = useQuery({
        queryKey: ['waste-request', wasteRequestId],
        queryFn: () => apiClient.get<WasteRequest>(`/api/orders/${wasteRequestId}`),
    });

    const { data: members } = useQuery({
        queryKey: ['members', { role: 'comercial' }],
        queryFn: () => apiClient.get<Member[]>('/api/members?role=comercial'),
    });

    const [viewingDocument, setViewingDocument] = useState<WasteRequestDocument | null>(null);

    const revalidate = useMutation({
        mutationFn: () =>
            apiClient.patch<WasteRequest>(`/api/orders/${wasteRequestId}/revalidate-client`, {}),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
            await queryClient.invalidateQueries({ queryKey: ['waste-request', wasteRequestId] });
            toast.success('Cliente validado, la solicitud avanzó.');
        },
        onError: (error) =>
            toast.error((error as ApiError).message ?? 'No se pudo revalidar el cliente.'),
    });

    const refreshTariffs = useMutation({
        mutationFn: () =>
            apiClient.post<WasteRequest>(`/api/orders/${wasteRequestId}/refresh-tariffs`, {}),
        onSuccess: async (result) => {
            queryClient.setQueryData(['waste-request', wasteRequestId], result);
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
        },
        onError: (error) => {
            toast.error(
                error instanceof ApiError && error.message
                    ? `No se pudieron actualizar las tarifas: ${error.message}`
                    : 'No se pudieron actualizar las tarifas de la solicitud.',
            );
        },
    });
    const { mutate: refreshTariffsMutate } = refreshTariffs;

    useEffect(() => {
        if (openQuoteOnMount) refreshTariffsMutate();
    }, [openQuoteOnMount, refreshTariffsMutate]);

    const refreshCartera = useMutation<WasteRequest, Error, { silent: boolean }>({
        mutationFn: () =>
            apiClient.post<WasteRequest>(`/api/orders/${wasteRequestId}/refresh-cartera`, {}),
        onSuccess: async (result, options) => {
            queryClient.setQueryData(['waste-request', wasteRequestId], result);
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
            if (!options.silent) {
                toast[result.carteraCheckFailed ? 'warning' : 'success'](
                    result.carteraCheckFailed
                        ? 'No se pudo verificar la cartera en Siesa.'
                        : 'Cartera verificada.',
                );
            }
        },
        onError: (error, options) => {
            if (!options.silent) {
                toast.error((error as ApiError).message ?? 'No se pudo verificar la cartera.');
            }
        },
    });

    const carteraAutoRefreshedFor = useRef<string | null>(null);
    const canRefreshCartera =
        !!wasteRequest &&
        wasteRequest.clientSiesaVerified &&
        !CARTERA_FROZEN_STATUSES.includes(wasteRequest.status) &&
        can('wasteRequest', 'update');
    const { mutate: refreshCarteraMutate } = refreshCartera;
    useEffect(() => {
        if (!canRefreshCartera || carteraAutoRefreshedFor.current === wasteRequestId) return;
        carteraAutoRefreshedFor.current = wasteRequestId;
        refreshCarteraMutate({ silent: true });
    }, [canRefreshCartera, wasteRequestId, refreshCarteraMutate]);

    const remove = useMutation({
        mutationFn: () => apiClient.delete<WasteRequest>(`/api/orders/${wasteRequestId}`),
        onSuccess: async () => {
            setShowDeleteConfirm(false);
            toast.success('Solicitud eliminada.');
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
            onDeleted();
        },
        onError: (error) =>
            toast.error((error as ApiError).message ?? 'No se pudo eliminar la solicitud.'),
    });

    const documentTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.documentType);
    const measurementUnits = useParametersForType(WASTE_REQUEST_CATALOG_CODES.measurementUnit);
    const vehicleTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType, { includeInactive: true });
    const weighingEnabled = useHasModule('WEIGHING');
    const axleConfigurations = useAxleConfigurations({ enabled: weighingEnabled });
    const pickupFrequencies = useParametersForType(WASTE_REQUEST_CATALOG_CODES.pickupFrequency);

    const nameById = (list: { id: string; name: string }[] | undefined, id: string | null) =>
        id ? (list?.find((p) => p.id === id)?.name ?? id) : '—';
    const { data: creditClient } = useQuery({
        queryKey: ['client', wasteRequest?.clientId],
        queryFn: () => apiClient.get<Client>(`/api/clients/${wasteRequest!.clientId}`),
        enabled: !!wasteRequest && wasteRequest.paymentTerms === 'CREDITO',
    });

    if (!wasteRequest) {
        return (
            <>
                <DialogHeader>
                    <DialogTitle>Cargando…</DialogTitle>
                </DialogHeader>
                <div>
                    <Skeleton className="h-40 w-full" />
                </div>
            </>
        );
    }

    const isCarteraPending =
        wasteRequest.status === 'BLOQUEADA' && wasteRequest.carteraHasOverdue === true;
    const canDecideCartera = isCarteraPending && can('wasteRequest', 'decideCartera');
    const canChangeStatus =
        can('wasteRequest', 'update') &&
        canChangeWasteRequestStatus(wasteRequest.status, { quotesEnabled }) &&
        (wasteRequest.status !== 'CERRADA' ||
            (can('wasteRequest', 'reopen') && canReopenWasteRequest(wasteRequest.services)));
    const canRevalidateClient =
        wasteRequest.status === 'PENDIENTE_CREACION_SIESA' && can('wasteRequest', 'validateClient');
    const isClientRejected = wasteRequest.status === 'RECHAZADA_CLIENTE';
    const canGenerateQuote =
        quotesEnabled &&
        wasteRequest.status === 'PENDIENTE_COTIZACION' &&
        can('wasteRequest', 'update');
    const canConfirmScheduling =
        isWasteRequestInProgress(wasteRequest.status) &&
        wasteRequest.requiresTransport &&
        wasteRequest.pendienteDeProgramacion &&
        can('wasteRequest', 'update');
    const canEditWasteRequest =
        can('wasteRequest', 'update') &&
        ((role?.split(',').includes('admin') ?? false) || wasteRequest.assignedMember?.id === memberId);
    const hasAnyAction =
        canConfirmScheduling ||
        canGenerateQuote ||
        canChangeStatus ||
        canRevalidateClient ||
        canDecideCartera ||
        can('wasteRequest', 'delete') ||
        can('wasteRequest', 'assignMember');

    return (
        <>
            <DialogHeader>
                <DialogTitle>{wasteRequest.folio}</DialogTitle>
                <div className="flex flex-wrap items-start justify-between gap-2 pt-1">
                    <div className="flex min-w-0 flex-col items-start gap-1">
                        <WasteRequestStatusBadge
                            status={wasteRequest.status}
                            pendienteDeProgramacion={wasteRequest.pendienteDeProgramacion}
                            clientSiesaVerified={wasteRequest.clientSiesaVerified}
                            carteraCheckFailed={wasteRequest.carteraCheckFailed}
                        />
                        <WasteRequestFlags
                            wasteRequest={wasteRequest}
                            className="flex flex-col items-start gap-1"
                        />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {canEditWasteRequest && (
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setEditMode((v) => !v)}
                            >
                                {editMode ? <Eye /> : <Pencil />}
                                {editMode ? 'Ver detalle' : 'Editar'}
                            </Button>
                        )}
                        {hasAnyAction && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button size="sm" variant="outline">
                                    <MoreHorizontal />
                                    Acciones
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-56">
                                {canConfirmScheduling && (
                                    <DropdownMenuItem onSelect={() => setShowScheduleForm(true)}>
                                        <CalendarCheck />
                                        Confirmar programación
                                    </DropdownMenuItem>
                                )}
                                {canGenerateQuote && (
                                    <DropdownMenuItem
                                        onSelect={() => {
                                            setShowQuoteForm(true);
                                            refreshTariffs.mutate();
                                        }}
                                    >
                                        <DollarSign />
                                        Generar cotización
                                    </DropdownMenuItem>
                                )}
                                {canChangeStatus && (
                                    <DropdownMenuItem
                                        onSelect={() => {
                                            setStatusPreset(undefined);
                                            setShowStatusForm(true);
                                        }}
                                    >
                                        <Settings2 />
                                        Cambiar estado
                                    </DropdownMenuItem>
                                )}
                                {canRevalidateClient && (
                                    <DropdownMenuItem
                                        disabled={revalidate.isPending}
                                        onSelect={() => revalidate.mutate()}
                                    > 
                                        <RefreshCw />
                                        {revalidate.isPending ? 'Revalidando…' : 'Revalidar cliente'}
                                    </DropdownMenuItem>
                                )}
                                {can('wasteRequest', 'assignMember') && (
                                    <DropdownMenuItem onSelect={() => setShowAssigneeForm(true)}>
                                        <UserRound />
                                        Asignar responsable
                                    </DropdownMenuItem>
                                )}
                                {canDecideCartera && (
                                    <>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem onSelect={() => setCarteraDecision('APROBAR')}>
                                            Aprobar continuidad
                                        </DropdownMenuItem>
                                        <DropdownMenuItem
                                            variant="destructive"
                                            onSelect={() => setCarteraDecision('RECHAZAR')}
                                        >
                                            Rechazar continuidad
                                        </DropdownMenuItem>
                                    </>
                                )}
                                {can('wasteRequest', 'delete') && (
                                    <>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem
                                            variant="destructive"
                                            onSelect={() => setShowDeleteConfirm(true)}
                                        >
                                            <Trash2 />
                                            Eliminar
                                        </DropdownMenuItem>
                                    </>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                    </div>
                </div>
            </DialogHeader>

            <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar la solicitud {wasteRequest.folio}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Esta acción no se puede deshacer. La solicitud dejará de aparecer en el
                            tablero.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction disabled={remove.isPending} onClick={() => remove.mutate()}>
                            {remove.isPending ? 'Eliminando…' : 'Eliminar'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <ResponsiveDialog open={showStatusForm} onOpenChange={setShowStatusForm}>
                <ResponsiveDialogContent>
                    <WasteRequestStatusForm
                        key={statusPreset ?? 'manual'}
                        wasteRequest={wasteRequest}
                        initialStatus={statusPreset}
                        onDone={() => setShowStatusForm(false)}
                    />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog
                open={showQuoteForm && canGenerateQuote && !refreshTariffs.isPending}
                onOpenChange={(open) => {
                    setShowQuoteForm(open);
                    if (!open) setQuoteReviewing(false);
                }}
            >
                <ResponsiveDialogContent size={quoteReviewing ? 'viewer' : 'wide'} fixedChrome>
                    <WasteRequestQuoteForm
                        key={[
                            ...wasteRequest.items.map(
                                (item) => `${item.tarifaResiduoId ?? ''}:${item.tariffValue ?? ''}`,
                            ),
                            `${wasteRequest.tarifaVehiculoId ?? ''}:${wasteRequest.vehicleTariffValue ?? ''}`,
                        ].join('|')}
                        wasteRequest={wasteRequest}
                        onReviewChange={setQuoteReviewing}
                        onDone={() => {
                            setShowQuoteForm(false);
                            setQuoteReviewing(false);
                        }}
                    />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={showScheduleForm} onOpenChange={setShowScheduleForm}>
                <ResponsiveDialogContent fixedChrome>
                    <WasteRequestScheduleForm
                        wasteRequest={wasteRequest}
                        onDone={() => setShowScheduleForm(false)}
                    />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!carteraDecision} onOpenChange={(open) => !open && setCarteraDecision(null)}>
                <ResponsiveDialogContent>
                    {carteraDecision && (
                        <WasteRequestCarteraDecisionForm
                            wasteRequest={wasteRequest}
                            decision={carteraDecision}
                            onDone={() => setCarteraDecision(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={showAssigneeForm} onOpenChange={setShowAssigneeForm}>
                <ResponsiveDialogContent>
                    <WasteRequestAssigneeForm
                        wasteRequest={wasteRequest}
                        members={members ?? []}
                        onDone={() => setShowAssigneeForm(false)}
                    />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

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

            {isClientRejected && (
                <Alert>
                    <AlertTriangle />
                    <AlertDescription className="flex flex-col gap-3">
                        <span>
                            El cliente rechazó la cotización
                            {wasteRequest.statusReason ? `: ${wasteRequest.statusReason}` : '.'}
                        </span>
                        {canChangeStatus && (
                            <span className="flex flex-wrap gap-2">
                                <Button
                                    size="sm"
                                    onClick={() => {
                                        setStatusPreset('PENDIENTE_COTIZACION');
                                        setShowStatusForm(true);
                                    }}
                                >
                                    Renegociar
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                        setStatusPreset('RECHAZADA');
                                        setShowStatusForm(true);
                                    }}
                                >
                                    Cerrar como rechazada
                                </Button>
                            </span>
                        )}
                    </AlertDescription>
                </Alert>
            )}

            {editMode && canEditWasteRequest ? (
                <div className="min-w-0">
                    <WasteRequestEditForm
                        key={String(wasteRequest.updatedAt)}
                        chrome="dialog"
                        wasteRequestId={wasteRequestId}
                        wasteRequest={wasteRequest}
                        onDone={() => setEditMode(false)}
                    />
                </div>
            ) : (
                (() => {
                    const showLogistics = wasteRequest.requiresTransport || wasteRequest.services.length > 0;
                    const showCartera =
                        wasteRequest.carteraHasOverdue !== null ||
                        wasteRequest.carteraCheckFailed === true ||
                        !!wasteRequest.carteraCheckedAt;
                    const carteraFailed = wasteRequest.carteraCheckFailed === true;
                    const showHistorial =
                        !!wasteRequest.observations || showCartera || !!wasteRequest.statusReason;

                    const detailTabs: { id: string; label: string; icon: LucideIcon; content: ReactNode }[] = [
                        {
                            id: 'solicitante',
                            label: 'Solicitante',
                            icon: User,
                            content: (
                                <DetailSection title="Solicitante" icon={User}>
                                    <DetailRow label="Tipo de cliente" value={wasteRequest.clientSiesaVerified ? 'Existente' : 'Nuevo'} />
                                    <div className="flex items-center justify-between gap-4 text-sm">
                                        <div className="flex items-center gap-2">
                                            <span className="text-muted-foreground">Responsable</span>
                                            {can('wasteRequest', 'assignMember') && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-6 gap-1 px-2 text-xs"
                                                    onClick={() => setShowAssigneeForm(true)}
                                                >
                                                    <UserRound className="size-3.5" />
                                                    {wasteRequest.assignedMember ? 'Cambiar' : 'Asignar'}
                                                </Button>
                                            )}
                                        </div>
                                        <span className="text-right font-medium text-foreground">
                                            {wasteRequest.assignedMember?.user.name ?? 'Sin asignar'}
                                        </span>
                                    </div>
                                    <DetailRow label="Tipo de documento" value={nameById(documentTypes.data, wasteRequest.requesterDocumentTypeId)} />
                                    {documentTypes.data?.find((d) => d.id === wasteRequest.requesterDocumentTypeId)?.code ===
                                        NIT_DOCUMENT_TYPE_CODE && (
                                        <DetailRow label="NIT" value={wasteRequest.requesterDocumentNumber} />
                                    )}
                                    <DetailRow label="Número de identificación" value={wasteRequest.requesterDocumentNumber} />
                                    {wasteRequest.requesterRut && (
                                        <DetailRow label="RUT" value={wasteRequest.requesterRut} />
                                    )}
                                    <DetailRow label="Nombre" value={wasteRequest.requesterName} />
                                    <DetailRow label="Correo" value={wasteRequest.requesterEmail} />
                                    <DetailRow label="Teléfono" value={wasteRequest.requesterPhone} />
                                    <DetailRow label="Representante legal" value={wasteRequest.legalRepresentative ?? '—'} />
                                    <DetailRow
                                        label="Cédula del representante"
                                        value={
                                            wasteRequest.legalRepresentativeDocument
                                                ? `${wasteRequest.legalRepresentativeDocument}${wasteRequest.legalRepresentativeDocumentPlace ? ` de ${wasteRequest.legalRepresentativeDocumentPlace}` : ''}`
                                                : '—'
                                        }
                                    />
                                    <DetailRow label="Generadores" value={formatGeneratorList(wasteRequest.generators)} />
                                    {wasteRequest.isPublicUtility && (
                                        <DetailRow label="Código NUAP" value={wasteRequest.nuapCode ?? '—'} />
                                    )}
                                </DetailSection>
                            ),
                        },
                        {
                            id: 'residuo',
                            label: 'Residuo',
                            icon: Package,
                            content: (
                                <>
                                    <DetailSection title="Residuos" icon={Package}>
                                        <div className="flex flex-col gap-3">
                                            {wasteRequest.items.map((item, index) => (
                                                <div
                                                    key={index}
                                                    className="flex flex-col gap-1 rounded-lg border border-border p-3"
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-sm font-medium text-foreground">
                                                            {item.wasteType?.name ?? item.wasteTypeId}
                                                        </span>
                                                        {item.lineValue !== null && (
                                                            <span className="text-sm font-semibold text-foreground">
                                                                {currencyFormatter.format(item.lineValue)}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <span className="text-xs text-muted-foreground">
                                                        {item.approximateQuantity} {nameById(measurementUnits.data, item.measurementUnitId)}
                                                        {item.tariffValue !== null &&
                                                            ` · ${currencyFormatter.format(item.tariffValue)} por unidad`}
                                                        {item.listTariffValue !== null &&
                                                            item.tariffValue !== null &&
                                                            item.listTariffValue !== item.tariffValue &&
                                                            ` · negociado (lista ${currencyFormatter.format(item.listTariffValue)})`}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                        {wasteRequest.vehicleTypeId && (
                                            <DetailRow label="Tipo de vehículo" value={nameById(vehicleTypes.data, wasteRequest.vehicleTypeId)} />
                                        )}
                                        {weighingEnabled && (wasteRequest.axleConfigurationId ? (
                                            <DetailRow label="Configuración de ejes" value={axleConfigurations.data?.items.find((c) => c.id === wasteRequest.axleConfigurationId)?.designacion ?? '—'} />
                                        ) : (
                                            wasteRequest.requiresTransport &&
                                            wasteRequest.tripsCount === null && (
                                                <DetailRow label="Configuración de ejes" value="Pendiente: se elige al cotizar" />
                                            )
                                        ))}
                                        {wasteRequest.requiresTransport && (
                                            <DetailRow
                                                label="Tarifa de transporte"
                                                value={
                                                    wasteRequest.tarifaVehiculoId && wasteRequest.vehicleTariffValue !== null
                                                        ? `${currencyFormatter.format(wasteRequest.vehicleTariffValue)} por viaje${wasteRequest.vehicleTypeId ? ` · ${nameById(vehicleTypes.data, wasteRequest.vehicleTypeId)}` : ''}`
                                                        : wasteRequest.vehicleTypeId
                                                          ? `Sin tarifa para ${nameById(vehicleTypes.data, wasteRequest.vehicleTypeId)}`
                                                          : 'Sin tarifa'
                                                }
                                            />
                                        )}
                                    </DetailSection>

                                    {(wasteRequest.tariffValue !== null || wasteRequest.quotedValue !== null || wasteRequest.tripsCount !== null) && (
                                        <DetailSection title="Servicio" icon={Wallet}>
                                            {wasteRequest.tripsCount !== null && (
                                                <DetailRow label="Viajes" value={String(wasteRequest.tripsCount)} />
                                            )}
                                            {wasteRequest.items.some((item) => item.lineValue !== null) && (
                                                <DetailRow
                                                    label="Disposición"
                                                    value={currencyFormatter.format(
                                                        wasteRequest.items.reduce((sum, item) => sum + (item.lineValue ?? 0), 0),
                                                    )}
                                                />
                                            )}
                                            {wasteRequest.transportValue !== null && (
                                                <DetailRow
                                                    label={
                                                        wasteRequest.vehicleTariffValue !== null && wasteRequest.tripsCount !== null
                                                            ? `Transporte (${wasteRequest.tripsCount} × ${currencyFormatter.format(wasteRequest.vehicleTariffValue)}${
                                                                  wasteRequest.listVehicleTariffValue !== null &&
                                                                  wasteRequest.listVehicleTariffValue !== wasteRequest.vehicleTariffValue
                                                                      ? `, negociado; lista ${currencyFormatter.format(wasteRequest.listVehicleTariffValue)}`
                                                                      : ''
                                                              })`
                                                            : 'Transporte'
                                                    }
                                                    value={currencyFormatter.format(wasteRequest.transportValue)}
                                                />
                                            )}
                                            {wasteRequest.tariffValue !== null && (
                                                <DetailRow label="Valor total" value={currencyFormatter.format(wasteRequest.tariffValue)} />
                                            )}
                                            {wasteRequest.quotedValue !== null &&
                                                wasteRequest.tariffValue !== null &&
                                                wasteRequest.quotedValue !== wasteRequest.tariffValue && (
                                                    <DetailRow
                                                        label="Ajuste comercial"
                                                        value={currencyFormatter.format(
                                                            Math.round((wasteRequest.quotedValue - wasteRequest.tariffValue) * 100) / 100,
                                                        )}
                                                    />
                                                )}
                                            {wasteRequest.quotedValue !== null && (
                                                <DetailRow label="Valor cotizado" value={currencyFormatter.format(wasteRequest.quotedValue)} />
                                            )}
                                            {wasteRequest.quoteVatValue != null && (
                                                <>
                                                    <DetailRow label={wasteRequest.quoteVatRate != null ? `IVA (${formatVatRate(wasteRequest.quoteVatRate)}%)` : 'IVA'} value={currencyFormatter.format(wasteRequest.quoteVatValue)} />
                                                    <DetailRow label="Total con IVA" value={currencyFormatter.format(quoteTotalWithVat(wasteRequest) ?? 0)} />
                                                </>
                                            )}
                                            {wasteRequest.quoteObservations && (
                                                <DetailRow label="Observaciones de cotización" value={wasteRequest.quoteObservations} />
                                            )}
                                        </DetailSection>
                                    )}
                                </>
                            ),
                        },
                        ...(showLogistics
                            ? [
                                  {
                                      id: 'logistica',
                                      label: 'Logística',
                                      icon: Truck,
                                      content: (
                                          <>
                                              {wasteRequest.requiresTransport && (
                                                  <DetailSection title="Transporte" icon={Truck}>
                                                      <DetailRow label="Departamento" value={wasteRequest.pickupDepartment ?? '—'} />
                                                      <DetailRow label="Ciudad" value={wasteRequest.pickupCity ?? '—'} />
                                                      <DetailRow label="Dirección" value={wasteRequest.pickupAddress ?? '—'} />
                                                      <DetailRow label="Frecuencia" value={nameById(pickupFrequencies.data, wasteRequest.pickupFrequencyId)} />
                                                      <DetailRow
                                                          label="Inicio de recolección"
                                                          value={
                                                              wasteRequest.pickupStartDate
                                                                  ? formatDateOnly(wasteRequest.pickupStartDate)
                                                                  : '—'
                                                          }
                                                      />
                                                      <DetailRow
                                                          label="Días"
                                                          value={
                                                              wasteRequest.pickupWeekdays.length > 0
                                                                  ? wasteRequest.pickupWeekdays.join(', ')
                                                                  : '—'
                                                          }
                                                      />
                                                  </DetailSection>
                                              )}

                                              {!wasteRequest.requiresTransport &&
                                                  (wasteRequest.deliveryVehicles?.length ?? 0) > 0 && (
                                                      <DetailSection title="Entrega en planta" icon={CalendarClock}>
                                                          <DetailRow
                                                              label="Vehículos"
                                                              value={(wasteRequest.deliveryVehicles ?? [])
                                                                  .map(
                                                                      (vehicle) =>
                                                                          `${vehicle.plate}${vehicle.isPrincipal ? ' (principal)' : ''}`,
                                                                  )
                                                                  .join(', ')}
                                                          />
                                                          {wasteRequest.deliveryProposal?.status === 'PENDIENTE' ? (
                                                              <DetailRow
                                                                  label="Programación"
                                                                  value={`Esperando aprobación (${wasteRequest.deliveryProposal.folio})`}
                                                              />
                                                          ) : (
                                                              <DetailRow
                                                                  label="Primera entrega"
                                                                  value={
                                                                      wasteRequest.deliveryDate
                                                                          ? formatDateOnly(wasteRequest.deliveryDate)
                                                                          : '—'
                                                                  }
                                                              />
                                                          )}
                                                      </DetailSection>
                                                  )}

                                              {!wasteRequest.requiresTransport && (
                                                  <WasteRequestDeliveryProposalsSection
                                                      proposals={wasteRequest.deliveryProposals}
                                                  />
                                              )}

                                              <WasteRequestProgressSection
                                                  wasteRequest={wasteRequest}
                                                  canClose={can('wasteRequest', 'update')}
                                              />

                                              <WasteRequestVehiclesSection
                                                  wasteRequest={wasteRequest}
                                                  canManage={can('wasteRequest', 'update')}
                                              />
                                          </>
                                      ),
                                  },
                              ]
                            : []),
                        {
                            id: 'documentos',
                            label: 'Documentos',
                            icon: FileText,
                            content: (
                                <WasteRequestDocumentsPanel
                                    wasteRequestId={wasteRequest.id}
                                    clientSiesaVerified={wasteRequest.clientSiesaVerified}
                                    canManage={can('wasteRequest', 'manageDocuments')}
                                    onView={setViewingDocument}
                                />
                            ),
                        },
                        {
                            id: 'autorizaciones',
                            label: 'Autorizaciones',
                            icon: ShieldCheck,
                            content: (
                                <DetailSection title="Autorizaciones" icon={ShieldCheck}>
                                    <DetailRow
                                        label="Condición de pago"
                                        value={
                                            wasteRequest.paymentTerms === 'CREDITO'
                                                ? 'Crédito'
                                                : 'Anticipado'
                                        }
                                    />
                                    <ConsentRow
                                        label="Estudio de crédito"
                                        granted={wasteRequest.creditStudyAuthorized}
                                        grantedText="Autorizado por el solicitante"
                                        deniedText="Sin autorización del solicitante"
                                    />
                                    <ConsentRow
                                        label="Tratamiento de datos personales"
                                        granted={wasteRequest.dataProcessingAccepted}
                                        grantedText="Política aceptada"
                                        deniedText="Política no aceptada"
                                    />
                                    {wasteRequest.paymentTerms === 'CREDITO' && (
                                        <>
                                            <div className="mt-1 border-t border-border pt-3">
                                                <DetailRow
                                                    label="Estudio de crédito del cliente"
                                                    value={
                                                        creditClient?.creditStudyStatus
                                                            ? CLIENT_CREDIT_STUDY_STATUS_LABEL[
                                                                  creditClient.creditStudyStatus
                                                              ]
                                                            : 'Sin estudio registrado'
                                                    }
                                                />
                                            </div>
                                            {creditClient?.creditStudyStatus === 'APROBADO' && (
                                                <DetailRow
                                                    label="Cupo aprobado"
                                                    value={
                                                        creditClient.creditLimit != null
                                                            ? currencyFormatter.format(
                                                                  creditClient.creditLimit,
                                                              )
                                                            : '—'
                                                    }
                                                />
                                            )}
                                            {creditClient?.creditStudyStatus === 'RECHAZADO' &&
                                                creditClient.creditStudyReason && (
                                                    <DetailRow
                                                        label="Motivo del rechazo"
                                                        value={creditClient.creditStudyReason}
                                                    />
                                                )}
                                        </>
                                    )}
                                    {wasteRequest.paymentTerms === 'CREDITO' &&
                                        !wasteRequest.creditStudyAuthorized && (
                                            <Alert variant="destructive">
                                                <AlertTriangle />
                                                <AlertDescription>
                                                    La solicitud es a crédito pero el solicitante no
                                                    autorizó el estudio. No consultes centrales de
                                                    riesgo sin esa autorización.
                                                </AlertDescription>
                                            </Alert>
                                        )}
                                </DetailSection>
                            ),
                        },
                        ...(showHistorial
                            ? [
                                  {
                                      id: 'historial',
                                      label: 'Historial',
                                      icon: History,
                                      content: (
                                          <>
                                              {wasteRequest.observations && (
                                                  <DetailSection title="Observaciones" icon={MessageSquare}>
                                                      <p className="text-sm text-foreground">{wasteRequest.observations}</p>
                                                  </DetailSection>
                                              )}

                                              {showCartera && (
                                                  <DetailSection title="Cartera" icon={AlertTriangle}>
                                                      <div className="flex items-center justify-between gap-4 text-sm">
                                                          <span className="text-muted-foreground">Estado de cartera</span>
                                                          {!wasteRequest.clientSiesaVerified ? (
                                                              <Badge variant="secondary">Cliente nuevo, sin crear en Siesa</Badge>
                                                          ) : carteraFailed ? (
                                                              <Badge variant="secondary">No se pudo verificar</Badge>
                                                          ) : wasteRequest.carteraHasOverdue ? (
                                                              <Badge variant="destructive">Vencida</Badge>
                                                          ) : (
                                                              <Badge variant="outline">Al día</Badge>
                                                          )}
                                                      </div>
                                                      {wasteRequest.clientSiesaVerified && carteraFailed && (
                                                          <DetailRow
                                                              label="Último dato válido"
                                                              value={
                                                                  wasteRequest.carteraHasOverdue === null
                                                                      ? 'Sin verificar'
                                                                      : wasteRequest.carteraHasOverdue
                                                                        ? 'Vencida'
                                                                        : 'Al día'
                                                              }
                                                          />
                                                      )}
                                                      <DetailRow
                                                          label="Última verificación"
                                                          value={
                                                              wasteRequest.carteraCheckedAt
                                                                  ? carteraDateTimeFormatter.format(
                                                                        new Date(wasteRequest.carteraCheckedAt),
                                                                    )
                                                                  : 'Sin verificar'
                                                          }
                                                      />
                                                      {wasteRequest.carteraOverdueApproved && (
                                                          <DetailRow label="Aprobada pese a cartera" value="Sí" />
                                                      )}
                                                      {!carteraFailed &&
                                                          wasteRequest.carteraHasOverdue === true &&
                                                          wasteRequest.status !== 'BLOQUEADA' && (
                                                              <Alert variant="destructive">
                                                                  <AlertTriangle />
                                                                  <AlertDescription>
                                                                      El cliente tiene cartera vencida en Siesa. El estado de la
                                                                      solicitud no cambió.
                                                                  </AlertDescription>
                                                              </Alert>
                                                          )}
                                                      {canRefreshCartera && (
                                                          <Button
                                                              size="sm"
                                                              variant="outline"
                                                              className="mt-1 self-start"
                                                              disabled={refreshCartera.isPending}
                                                              onClick={() => refreshCartera.mutate({ silent: false })}
                                                          >
                                                              <RefreshCw
                                                                  className={refreshCartera.isPending ? 'animate-spin' : undefined}
                                                              />
                                                              {refreshCartera.isPending ? 'Verificando…' : 'Verificar ahora'}
                                                          </Button>
                                                      )}
                                                  </DetailSection>
                                              )}

                                              {wasteRequest.statusReason && (
                                                  <DetailSection title="Último cambio de estado" icon={History}>
                                                      <DetailRow label="Motivo" value={wasteRequest.statusReason} />
                                                      <DetailRow
                                                          label="Usuario"
                                                          value={wasteRequest.statusChangedByName ?? '—'}
                                                      />
                                                      <DetailRow
                                                          label="Fecha"
                                                          value={
                                                              wasteRequest.statusChangedAt
                                                                  ? formatDateTime(wasteRequest.statusChangedAt, {
                                                                        dateStyle: 'medium',
                                                                        timeStyle: 'short',
                                                                    })
                                                                  : '—'
                                                          }
                                                      />
                                                  </DetailSection>
                                              )}
                                          </>
                                      ),
                                  },
                              ]
                            : []),
                    ];

                    return (
                        <Tabs value={activeDetailTab} onValueChange={setActiveDetailTab}>
                            <PagedTabsList tabs={detailTabs} value={activeDetailTab} />
                            {detailTabs.map((t) => (
                                <TabsContent key={t.id} value={t.id} className="pt-3">
                                    <motion.div
                                        key={t.id}
                                        variants={fadeUp}
                                        initial="hidden"
                                        animate="visible"
                                        className="flex flex-col gap-4"
                                    >
                                        {t.content}
                                    </motion.div>
                                </TabsContent>
                            ))}
                        </Tabs>
                    );
                })()
            )}
        </>
    );
}

function DetailSection({
    title,
    icon: Icon,
    children,
}: {
    title: string;
    icon?: LucideIcon;
    children: ReactNode;
}) {
    return (
        <section className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-4">
            <div className="flex items-center gap-2">
                {Icon && (
                    <div className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <Icon className="size-3.5" />
                    </div>
                )}
                <h3 className="text-sm font-semibold text-foreground">{title}</h3>
            </div>
            <div className="flex flex-col gap-1.5">{children}</div>
        </section>
    );
}

function ConsentRow({
    label,
    granted,
    grantedText,
    deniedText,
}: {
    label: string;
    granted: boolean;
    grantedText: string;
    deniedText: string;
}) {
    return (
        <div className="flex items-start justify-between gap-4 text-sm">
            <span className="text-muted-foreground">{label}</span>
            <span
                className={
                    granted
                        ? 'flex items-center gap-1.5 text-right font-medium text-emerald-600 dark:text-emerald-400'
                        : 'flex items-center gap-1.5 text-right font-medium text-muted-foreground'
                }
            >
                {granted ? (
                    <CheckCircle2 className="size-3.5 shrink-0" />
                ) : (
                    <XCircle className="size-3.5 shrink-0" />
                )}
                {granted ? grantedText : deniedText}
            </span>
        </div>
    );
}

function DetailRow({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex items-baseline justify-between gap-4 text-sm">
            <span className="text-muted-foreground">{label}</span>
            <span className="text-right font-medium text-foreground">{value}</span>
        </div>
    );
}
