import { useState, type ReactNode } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    WASTE_REQUEST_STATUS_LABEL,
    WASTE_REQUEST_STATUS_VARIANT,
    type ClientRespondWasteRequest,
    type WasteRequest,
    type WasteRequestDocument,
} from '@repo/shared';
import { AlertCircle, ChevronLeft, Download } from 'lucide-react';
import { toast } from 'sonner';
import { requireClientSession } from '../lib/route-guards';
import { apiClient, ApiError } from '../lib/api-client';
import { PortalLayout } from '../components/PortalLayout';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Textarea } from '../components/ui/textarea';
import { Label } from '../components/ui/label';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Skeleton } from '../components/ui/skeleton';

const currencyFormatter = new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
});

export const Route = createFileRoute('/portal_/$id')({
    beforeLoad: async ({ context }) => {
        await requireClientSession(context.queryClient);
    },
    component: PortalDetailPage,
});

function PortalDetailPage() {
    const { id } = Route.useParams();
    const queryClient = useQueryClient();
    const [rejecting, setRejecting] = useState(false);
    const [reason, setReason] = useState('');

    const requestQueryKey = ['client-portal-waste-request', id];

    const { data: wasteRequest, error } = useQuery({
        queryKey: requestQueryKey,
        queryFn: () => apiClient.get<WasteRequest>(`/api/client-portal/waste-requests/${id}`),
    });

    const { data: documents } = useQuery({
        queryKey: ['client-portal-waste-request-documents', id],
        queryFn: () =>
            apiClient.get<WasteRequestDocument[]>(`/api/client-portal/waste-requests/${id}/documents`),
        enabled: !!wasteRequest,
    });

    const respond = useMutation({
        mutationFn: (body: ClientRespondWasteRequest) =>
            apiClient.post<WasteRequest>(`/api/client-portal/waste-requests/${id}/respond`, body),
        onSuccess: async () => {
            toast.success('Respuesta registrada.');
            setRejecting(false);
            await queryClient.invalidateQueries({ queryKey: requestQueryKey });
            await queryClient.invalidateQueries({ queryKey: ['client-portal-waste-requests'] });
        },
        onError: (err) => toast.error((err as ApiError).message ?? 'No se pudo registrar la respuesta.'),
    });

    return (
        <PortalLayout title="Detalle de solicitud">
            <Link to="/portal" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
                <ChevronLeft className="size-4" />
                Volver
            </Link>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudo cargar la solicitud.'}
                    </AlertDescription>
                </Alert>
            )}

            {!wasteRequest && !error && <Skeleton className="h-64 w-full" />}

            {wasteRequest && (
                <div className="flex flex-col gap-6">
                    <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm text-muted-foreground">{wasteRequest.folio}</span>
                        <Badge variant={WASTE_REQUEST_STATUS_VARIANT[wasteRequest.status]}>
                            {WASTE_REQUEST_STATUS_LABEL[wasteRequest.status]}
                        </Badge>
                    </div>

                    <Section title="Solicitante">
                        <Row label="Nombre" value={wasteRequest.requesterName} />
                        <Row label="Documento" value={wasteRequest.requesterDocumentNumber} />
                        <Row label="Correo" value={wasteRequest.requesterEmail} />
                        <Row label="Teléfono" value={wasteRequest.requesterPhone} />
                    </Section>

                    <Section title="Residuos">
                        {wasteRequest.items.map((item, index) => (
                            <Row
                                key={index}
                                label={`Residuo ${index + 1}`}
                                value={`${item.approximateQuantity} ${item.measurementUnitId || ''}`.trim()}
                            />
                        ))}
                        {(wasteRequest.pickupDepartment || wasteRequest.pickupCity) && (
                            <Row
                                label="Ciudad de recolección"
                                value={[wasteRequest.pickupCity, wasteRequest.pickupDepartment]
                                    .filter(Boolean)
                                    .join(', ')}
                            />
                        )}
                        {wasteRequest.pickupAddress && (
                            <Row label="Dirección de recolección" value={wasteRequest.pickupAddress} />
                        )}
                    </Section>

                    {wasteRequest.tariffValue !== null && (
                        <Section title="Servicio">
                            <Row
                                label="Valor total"
                                value={currencyFormatter.format(wasteRequest.tariffValue)}
                            />
                        </Section>
                    )}

                    {wasteRequest.observations && (
                        <Section title="Observaciones">
                            <p className="text-sm text-foreground">{wasteRequest.observations}</p>
                        </Section>
                    )}

                    {wasteRequest.statusReason && (
                        <Section title="Último cambio de estado">
                            <p className="text-sm text-foreground">{wasteRequest.statusReason}</p>
                        </Section>
                    )}

                    <Section title="Documentos">
                        {!documents?.length && (
                            <p className="text-sm text-muted-foreground">Sin documentos disponibles.</p>
                        )}
                        {documents?.map((doc) => (
                            <a
                                key={doc.id}
                                href={`${import.meta.env.VITE_API_URL}/api/client-portal/waste-requests/${wasteRequest.id}/documents/${doc.id}`}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center justify-between gap-2 rounded-lg border border-border p-2 text-sm hover:bg-muted"
                            >
                                <span>{doc.originalName}</span>
                                <Download className="size-4 text-muted-foreground" />
                            </a>
                        ))}
                    </Section>

                    {wasteRequest.status === 'COTIZADA' && (
                        <Section title="Tu respuesta">
                            {!rejecting && (
                                <div className="flex gap-2">
                                    <Button
                                        onClick={() => respond.mutate({ decision: 'ACEPTADA_CLIENTE' })}
                                        disabled={respond.isPending}
                                    >
                                        Aceptar
                                    </Button>
                                    <Button
                                        variant="outline"
                                        onClick={() => setRejecting(true)}
                                        disabled={respond.isPending}
                                    >
                                        Rechazar
                                    </Button>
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
                                    />
                                    <div className="flex justify-end gap-2">
                                        <Button variant="ghost" onClick={() => setRejecting(false)}>
                                            Cancelar
                                        </Button>
                                        <Button
                                            variant="destructive"
                                            disabled={!reason.trim() || respond.isPending}
                                            onClick={() =>
                                                respond.mutate({
                                                    decision: 'RECHAZADA_CLIENTE',
                                                    reason: reason.trim(),
                                                })
                                            }
                                        >
                                            Confirmar rechazo
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </Section>
                    )}
                </div>
            )}
        </PortalLayout>
    );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="flex flex-col gap-2">
            <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
            <div className="flex flex-col gap-1.5">{children}</div>
        </section>
    );
}

function Row({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex items-baseline justify-between gap-4 text-sm">
            <span className="text-muted-foreground">{label}</span>
            <span className="text-right font-medium text-foreground">{value}</span>
        </div>
    );
}
