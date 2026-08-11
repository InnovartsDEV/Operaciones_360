import { useEffect, useState, type ReactNode } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
    WASTE_REQUEST_STATUS_TRANSITIONS,
    type Tariff,
    type WasteRequest,
    type WasteRequestDocument,
    type WasteRequestStatus,
} from '@repo/shared';
import { Plus, AlertCircle, Download, Truck, Settings, FileUp, CheckCircle2, Columns3, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { WASTE_REQUEST_CATALOG_CODES, useParametersForType } from '../lib/waste-request-catalogs';
import { AppLayout } from '../components/AppLayout';
import { WasteRequestForm, wasteRequestsQueryKey } from '../components/forms/WasteRequestForm';
import { WasteRequestStatusForm } from '../components/forms/WasteRequestStatusForm';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Card } from '../components/ui/card';
import { fadeUp, staggerContainer } from '../lib/motion';
import { Dialog, DialogContent } from '../components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '../components/ui/sheet';
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '../components/ui/alert-dialog';

export const Route = createFileRoute('/waste-requests')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'wasteRequest');
    },
    component: WasteRequestsPage,
});

// Fixed left-to-right progression of the kanban board — mirrors how a
// request actually moves (RN-04/RN-06), not alphabetical or DB order.
const STATUS_COLUMNS: WasteRequestStatus[] = [
    'PENDIENTE',
    'PROGRAMADA',
    'PENDIENTE_VALIDACION_CARTERA',
    'RETENIDA_CARTERA',
    'PENDIENTE_VALIDACION_CLIENTE',
    'PENDIENTE_COTIZACION',
    'COTIZADA',
    'ACEPTADA_CLIENTE',
    'RECHAZADA_CLIENTE',
];

const STATUS_LABEL: Record<WasteRequestStatus, string> = {
    PENDIENTE: 'Pendiente',
    PROGRAMADA: 'Programada',
    PENDIENTE_VALIDACION_CARTERA: 'Pendiente validación cartera',
    RETENIDA_CARTERA: 'Retenida por cartera',
    PENDIENTE_VALIDACION_CLIENTE: 'Pendiente validación de cliente',
    PENDIENTE_COTIZACION: 'Pendiente cotización',
    COTIZADA: 'Cotizada',
    ACEPTADA_CLIENTE: 'Aceptada por el cliente',
    RECHAZADA_CLIENTE: 'Rechazada por el cliente',
};

const STATUS_VARIANT: Record<WasteRequestStatus, 'secondary' | 'default' | 'outline' | 'destructive'> = {
    PENDIENTE: 'secondary',
    PROGRAMADA: 'default',
    PENDIENTE_VALIDACION_CARTERA: 'outline',
    RETENIDA_CARTERA: 'destructive',
    PENDIENTE_VALIDACION_CLIENTE: 'outline',
    PENDIENTE_COTIZACION: 'secondary',
    COTIZADA: 'default',
    ACEPTADA_CLIENTE: 'default',
    RECHAZADA_CLIENTE: 'destructive',
};

// Exception statuses (blocked/terminal-negative) are hidden by default so
// the board fits without horizontal scroll for the common happy path —
// still reachable via the column toggle, never deleted from STATUS_COLUMNS.
const DEFAULT_HIDDEN_STATUSES: WasteRequestStatus[] = [
    'PENDIENTE_VALIDACION_CARTERA',
    'RETENIDA_CARTERA',
    'PENDIENTE_VALIDACION_CLIENTE',
    'RECHAZADA_CLIENTE',
];

const HIDDEN_COLUMNS_STORAGE_KEY = 'waste-requests-kanban-hidden-columns';

function loadHiddenColumns(): Set<WasteRequestStatus> {
    try {
        const raw = localStorage.getItem(HIDDEN_COLUMNS_STORAGE_KEY);
        if (!raw) return new Set(DEFAULT_HIDDEN_STATUSES);
        const parsed = JSON.parse(raw) as WasteRequestStatus[];
        return new Set(parsed.filter((s) => STATUS_COLUMNS.includes(s)));
    } catch {
        return new Set(DEFAULT_HIDDEN_STATUSES);
    }
}

// The board shows every matching request grouped by column rather than a
// paginated list — high enough to cover normal volume without a second
// fetch; a column-level "load more" can replace this if it's ever hit.
const BOARD_LIMIT = 200;

type WasteRequestsResponse = { items: WasteRequest[]; total: number };

const currencyFormatter = new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
});

function WasteRequestsPage() {
    const { can } = usePermissions();
    const [search, setSearch] = useState('');
    const [hiddenStatuses, setHiddenStatuses] = useState<Set<WasteRequestStatus>>(loadHiddenColumns);

    useEffect(() => {
        localStorage.setItem(HIDDEN_COLUMNS_STORAGE_KEY, JSON.stringify([...hiddenStatuses]));
    }, [hiddenStatuses]);

    function toggleStatus(status: WasteRequestStatus) {
        setHiddenStatuses((prev) => {
            const next = new Set(prev);
            if (next.has(status)) next.delete(status);
            else next.add(status);
            return next;
        });
    }

    const { data, isPending, error } = useQuery({
        queryKey: [...wasteRequestsQueryKey, search],
        queryFn: () =>
            apiClient.get<WasteRequestsResponse>(
                `/api/waste-requests?limit=${BOARD_LIMIT}` +
                    (search ? `&search=${encodeURIComponent(search)}` : ''),
            ),
    });

    const wasteTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.wasteType);
    const wasteTypeName = (id: string) => wasteTypes.data?.find((p) => p.id === id)?.name ?? id;

    const requests = data?.items;

    const hiddenWithRequests = STATUS_COLUMNS.filter(
        (status) => hiddenStatuses.has(status) && requests?.some((wr) => wr.status === status),
    );
    const visibleColumns = STATUS_COLUMNS.filter((status) => !hiddenStatuses.has(status));

    const [showForm, setShowForm] = useState(false);
    const [detailTarget, setDetailTarget] = useState<WasteRequest | null>(null);

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Solicitudes de recolección' }]}>
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-semibold text-foreground">Solicitudes de recolección</h1>
                <div className="flex items-center gap-2">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" size="sm">
                                <Columns3 />
                                Columnas
                                {hiddenStatuses.size > 0 && (
                                    <Badge variant="secondary" className="ml-1">
                                        {hiddenStatuses.size} ocultas
                                    </Badge>
                                )}
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-64">
                            <DropdownMenuLabel>Estados visibles</DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            {STATUS_COLUMNS.map((status) => (
                                <DropdownMenuCheckboxItem
                                    key={status}
                                    checked={!hiddenStatuses.has(status)}
                                    onSelect={(e) => e.preventDefault()}
                                    onCheckedChange={() => toggleStatus(status)}
                                >
                                    {STATUS_LABEL[status]}
                                </DropdownMenuCheckboxItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                    {can('wasteRequest', 'export') && (
                        <Button variant="outline" size="sm" asChild>
                            <a
                                href={
                                    `${import.meta.env.VITE_API_URL}/api/waste-requests/export` +
                                    (search ? `?search=${encodeURIComponent(search)}` : '')
                                }
                                target="_blank"
                                rel="noreferrer"
                            >
                                <Download />
                                Exportar CSV
                            </a>
                        </Button>
                    )}
                    {can('wasteRequest', 'manageNotificationSettings') && (
                        <Button variant="outline" size="icon" asChild>
                            <Link to="/waste-requests/settings" aria-label="Configuración de notificaciones">
                                <Settings />
                            </Link>
                        </Button>
                    )}
                    {can('wasteRequest', 'create') && (
                        <Button onClick={() => setShowForm(true)}>
                            <Plus />
                            Nueva solicitud
                        </Button>
                    )}
                </div>
            </div>

            <div className="grid max-w-xs gap-2">
                <Label htmlFor="filter-search">Buscar por folio o solicitante</Label>
                <Input
                    id="filter-search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Ej. RCH-00001"
                />
            </div>

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="sm:max-w-2xl">
                    <WasteRequestForm onDone={() => setShowForm(false)} />
                </DialogContent>
            </Dialog>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar las solicitudes.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <div className="flex gap-4">
                    <Skeleton className="h-96 w-72 shrink-0" />
                    <Skeleton className="h-96 w-72 shrink-0" />
                    <Skeleton className="h-96 w-72 shrink-0" />
                    <Skeleton className="h-96 w-72 shrink-0" />
                </div>
            )}

            {!isPending && (!requests || requests.length === 0) && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                    {search ? 'Ninguna solicitud coincide con la búsqueda.' : 'Todavía no hay solicitudes.'}
                </p>
            )}

            {hiddenWithRequests.length > 0 && (
                <Alert>
                    <AlertCircle />
                    <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                            {hiddenWithRequests.length === 1
                                ? `Hay solicitudes en "${STATUS_LABEL[hiddenWithRequests[0]]}", que está oculta.`
                                : `Hay solicitudes en ${hiddenWithRequests.length} estados ocultos.`}
                        </span>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                                setHiddenStatuses((prev) => {
                                    const next = new Set(prev);
                                    hiddenWithRequests.forEach((s) => next.delete(s));
                                    return next;
                                })
                            }
                        >
                            Mostrar
                        </Button>
                    </AlertDescription>
                </Alert>
            )}

            {!!requests?.length && (
                <div className="flex flex-1 gap-4 overflow-x-auto pb-2">
                    {visibleColumns.map((status) => {
                        const columnRequests = requests.filter((wr) => wr.status === status);
                        return (
                            <div key={status} className="flex w-72 shrink-0 flex-col gap-3">
                                <div className="flex items-center justify-between px-1">
                                    <div className="flex items-center gap-2">
                                        <Badge variant={STATUS_VARIANT[status]}>{STATUS_LABEL[status]}</Badge>
                                    </div>
                                    <span className="text-xs text-muted-foreground">{columnRequests.length}</span>
                                </div>
                                <motion.div
                                    variants={staggerContainer}
                                    initial="hidden"
                                    animate="visible"
                                    className="flex flex-col gap-2 overflow-y-auto rounded-lg bg-muted/30 p-2"
                                    style={{ minHeight: '4rem' }}
                                >
                                    {columnRequests.length === 0 && (
                                        <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                                            Sin solicitudes
                                        </p>
                                    )}
                                    {columnRequests.map((wr) => (
                                        <motion.div key={wr.id} variants={fadeUp}>
                                            <Card
                                                size="sm"
                                                role="button"
                                                tabIndex={0}
                                                onClick={() => setDetailTarget(wr)}
                                                onKeyDown={(e) => e.key === 'Enter' && setDetailTarget(wr)}
                                                className="cursor-pointer gap-2 px-3 transition-colors hover:bg-muted"
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="font-mono text-xs text-muted-foreground">{wr.folio}</span>
                                                    {wr.requiresTransport && (
                                                        <Truck className="size-3.5 text-muted-foreground" />
                                                    )}
                                                </div>
                                                <p className="text-sm font-medium text-foreground">{wr.requesterName}</p>
                                                <p className="text-xs text-muted-foreground">{wasteTypeName(wr.wasteTypeId)}</p>
                                                {wr.tariffValue !== null && (
                                                    <p className="text-xs font-medium text-foreground">
                                                        {currencyFormatter.format(wr.tariffValue)}
                                                    </p>
                                                )}
                                                <p className="text-xs text-muted-foreground">
                                                    {new Date(wr.submittedAt).toLocaleDateString('es-CO')}
                                                </p>
                                            </Card>
                                        </motion.div>
                                    ))}
                                </motion.div>
                            </div>
                        );
                    })}
                </div>
            )}

            <Sheet open={!!detailTarget} onOpenChange={(open) => !open && setDetailTarget(null)}>
                <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
                    {detailTarget && (
                        <WasteRequestDetail
                            wasteRequestId={detailTarget.id}
                            onDeleted={() => setDetailTarget(null)}
                        />
                    )}
                </SheetContent>
            </Sheet>
        </AppLayout>
    );
}

function WasteRequestDetail({
    wasteRequestId,
    onDeleted,
}: {
    wasteRequestId: string;
    onDeleted: () => void;
}) {
    const { can } = usePermissions();
    const queryClient = useQueryClient();
    const [showStatusForm, setShowStatusForm] = useState(false);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

    const { data: wasteRequest } = useQuery({
        queryKey: ['waste-request', wasteRequestId],
        queryFn: () => apiClient.get<WasteRequest>(`/api/waste-requests/${wasteRequestId}`),
    });

    const documentsQueryKey = ['waste-request-documents', wasteRequestId];

    const revalidate = useMutation({
        mutationFn: () =>
            apiClient.patch<WasteRequest>(`/api/waste-requests/${wasteRequestId}/revalidate-client`, {}),
        onSuccess: async (result) => {
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
            await queryClient.invalidateQueries({ queryKey: ['waste-request', wasteRequestId] });
            if (result.status === 'PENDIENTE_VALIDACION_CLIENTE') {
                toast.warning('Cliente aún no encontrado en SIESA.');
            } else {
                toast.success('Cliente validado, la solicitud avanzó.');
            }
        },
        onError: (error) =>
            toast.error((error as ApiError).message ?? 'No se pudo revalidar el cliente.'),
    });

    const remove = useMutation({
        mutationFn: () => apiClient.delete<WasteRequest>(`/api/waste-requests/${wasteRequestId}`),
        onSuccess: async () => {
            setShowDeleteConfirm(false);
            toast.success('Solicitud eliminada.');
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
            onDeleted();
        },
        onError: (error) =>
            toast.error((error as ApiError).message ?? 'No se pudo eliminar la solicitud.'),
    });

    const uploadQuote = useMutation({
        mutationFn: (file: File) => {
            const formData = new FormData();
            formData.append('documentKind', 'COTIZACION');
            formData.append('file', file);
            return apiClient.postForm<WasteRequestDocument>(
                `/api/waste-requests/${wasteRequestId}/documents`,
                formData,
            );
        },
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: documentsQueryKey });
            toast.success('Documento de cotización cargado.');
        },
        onError: (error) =>
            toast.error((error as ApiError).message ?? 'No se pudo cargar el documento.'),
    });

    const documentTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.documentType);
    const wasteTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.wasteType);
    const measurementUnits = useParametersForType(WASTE_REQUEST_CATALOG_CODES.measurementUnit);
    const vehicleTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType);
    const pickupFrequencies = useParametersForType(WASTE_REQUEST_CATALOG_CODES.pickupFrequency);
    const requiredDocuments = useParametersForType(WASTE_REQUEST_CATALOG_CODES.requiredDocument);

    const nameById = (list: typeof documentTypes.data, id: string | null) =>
        id ? (list?.find((p) => p.id === id)?.name ?? id) : '—';
    const nameByCode = (code: string) => requiredDocuments.data?.find((p) => p.code === code)?.name ?? code;

    const { data: documents } = useQuery({
        queryKey: documentsQueryKey,
        queryFn: () =>
            apiClient.get<WasteRequestDocument[]>(`/api/waste-requests/${wasteRequestId}/documents`),
    });

    const { data: tariff } = useQuery({
        queryKey: ['tariff', wasteRequest?.tariffId],
        queryFn: () => apiClient.get<Tariff>(`/api/tariffs/${wasteRequest!.tariffId}`),
        enabled: !!wasteRequest?.tariffId,
    });

    if (!wasteRequest) {
        return (
            <>
                <SheetHeader>
                    <SheetTitle>Cargando…</SheetTitle>
                </SheetHeader>
                <div className="px-4 pb-6">
                    <Skeleton className="h-40 w-full" />
                </div>
            </>
        );
    }

    const canChangeStatus =
        can('wasteRequest', 'update') &&
        (WASTE_REQUEST_STATUS_TRANSITIONS[wasteRequest.status] ?? []).length > 0;
    const canRevalidateClient =
        wasteRequest.status === 'PENDIENTE_VALIDACION_CLIENTE' &&
        can('wasteRequest', 'validateClient');
    const canUploadQuote =
        wasteRequest.status === 'PENDIENTE_COTIZACION' && can('wasteRequest', 'update');

    return (
        <>
            <SheetHeader>
                <SheetTitle>{wasteRequest.folio}</SheetTitle>
                <SheetDescription className="flex flex-wrap items-center gap-2">
                    <Badge variant={STATUS_VARIANT[wasteRequest.status]}>
                        {STATUS_LABEL[wasteRequest.status]}
                    </Badge>
                    {canChangeStatus && (
                        <Button size="sm" variant="outline" onClick={() => setShowStatusForm(true)}>
                            Cambiar estado
                        </Button>
                    )}
                    {canRevalidateClient && (
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => revalidate.mutate()}
                            disabled={revalidate.isPending}
                        >
                            {revalidate.isPending ? 'Revalidando…' : 'Revalidar cliente'}
                        </Button>
                    )}
                    {can('wasteRequest', 'delete') && (
                        <Button
                            size="sm"
                            variant="outline"
                            className="text-destructive hover:text-destructive"
                            onClick={() => setShowDeleteConfirm(true)}
                        >
                            <Trash2 />
                            Eliminar
                        </Button>
                    )}
                </SheetDescription>
            </SheetHeader>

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

            <Dialog open={showStatusForm} onOpenChange={setShowStatusForm}>
                <DialogContent>
                    <WasteRequestStatusForm
                        wasteRequest={wasteRequest}
                        onDone={() => setShowStatusForm(false)}
                    />
                </DialogContent>
            </Dialog>

            <div className="flex flex-col gap-6 px-4 pb-6">
                <DetailSection title="Solicitante">
                    <DetailRow label="Tipo de documento" value={nameById(documentTypes.data, wasteRequest.requesterDocumentTypeId)} />
                    <DetailRow label="Número de documento" value={wasteRequest.requesterDocumentNumber} />
                    {wasteRequest.requesterRut && (
                        <DetailRow label="RUT" value={wasteRequest.requesterRut} />
                    )}
                    <DetailRow label="Nombre" value={wasteRequest.requesterName} />
                    <DetailRow label="Correo" value={wasteRequest.requesterEmail} />
                    <DetailRow label="Teléfono" value={wasteRequest.requesterPhone} />
                    {wasteRequest.isPublicUtility && (
                        <DetailRow label="Código NUAP" value={wasteRequest.nuapCode ?? '—'} />
                    )}
                </DetailSection>

                <DetailSection title="Residuo">
                    <DetailRow label="Tipo de residuo" value={nameById(wasteTypes.data, wasteRequest.wasteTypeId)} />
                    <DetailRow
                        label="Cantidad aproximada"
                        value={`${wasteRequest.approximateQuantity} ${nameById(measurementUnits.data, wasteRequest.measurementUnitId)}`}
                    />
                    {wasteRequest.vehicleTypeId && (
                        <DetailRow label="Tipo de vehículo" value={nameById(vehicleTypes.data, wasteRequest.vehicleTypeId)} />
                    )}
                </DetailSection>

                {wasteRequest.tariffValue !== null && (
                    <DetailSection title="Servicio">
                        <DetailRow label="Tarifa" value={tariff?.name ?? '—'} />
                        <DetailRow label="Valor" value={currencyFormatter.format(wasteRequest.tariffValue)} />
                    </DetailSection>
                )}

                {wasteRequest.requiresTransport && (
                    <DetailSection title="Transporte">
                        <DetailRow label="Dirección" value={wasteRequest.pickupAddress ?? '—'} />
                        <DetailRow label="Frecuencia" value={nameById(pickupFrequencies.data, wasteRequest.pickupFrequencyId)} />
                    </DetailSection>
                )}

                {wasteRequest.observations && (
                    <DetailSection title="Observaciones">
                        <p className="text-sm text-foreground">{wasteRequest.observations}</p>
                    </DetailSection>
                )}

                {wasteRequest.carteraHasOverdue !== null && (
                    <DetailSection title="Cartera">
                        <DetailRow label="Cartera vencida" value={wasteRequest.carteraHasOverdue ? 'Sí' : 'No'} />
                    </DetailSection>
                )}

                {wasteRequest.statusReason && (
                    <DetailSection title="Último cambio de estado">
                        <DetailRow label="Motivo" value={wasteRequest.statusReason} />
                    </DetailSection>
                )}

                <DetailSection title="Documentos">
                    {canUploadQuote && (
                        <div className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-border p-3">
                            <div className="flex items-center gap-2">
                                {documents?.some((d) => d.documentKind === 'COTIZACION') ? (
                                    <CheckCircle2 className="size-4 text-primary" />
                                ) : (
                                    <FileUp className="size-4 text-muted-foreground" />
                                )}
                                <span className="text-sm">Documento de cotización</span>
                            </div>
                            <label className={uploadQuote.isPending ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}>
                                <span className="text-sm font-medium text-primary underline-offset-2 hover:underline">
                                    {uploadQuote.isPending
                                        ? 'Cargando…'
                                        : documents?.some((d) => d.documentKind === 'COTIZACION')
                                          ? 'Reemplazar'
                                          : 'Cargar archivo'}
                                </span>
                                <input
                                    type="file"
                                    accept=".pdf,.jpg,.jpeg,.png"
                                    className="hidden"
                                    disabled={uploadQuote.isPending}
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        e.target.value = '';
                                        if (file) uploadQuote.mutate(file);
                                    }}
                                />
                            </label>
                        </div>
                    )}
                    {!documents?.length && <p className="text-sm text-muted-foreground">Sin documentos cargados.</p>}
                    {documents?.map((doc) => (
                        <a
                            key={doc.id}
                            href={`${import.meta.env.VITE_API_URL}/api/waste-requests/${wasteRequest.id}/documents/${doc.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center justify-between gap-2 rounded-lg border border-border p-2 text-sm hover:bg-muted"
                        >
                            <span>{nameByCode(doc.documentKind)}</span>
                            <Download className="size-4 text-muted-foreground" />
                        </a>
                    ))}
                </DetailSection>
            </div>
        </>
    );
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="flex flex-col gap-2">
            <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
            <div className="flex flex-col gap-1.5">{children}</div>
        </section>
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
