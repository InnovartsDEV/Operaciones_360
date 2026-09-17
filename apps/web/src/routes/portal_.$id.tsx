import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
    ClientRespondWasteRequest,
    Parameter,
    WasteRequest,
    WasteRequestDocument,
} from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { requireClientSession } from '../lib/route-guards';
import { apiClient, ApiError } from '../lib/api-client';
import { portalCurrency, type WasteTypeNames } from '../lib/portal';
import { formatDateOnly } from '../lib/date-only';
import { useIsPortalDesktop } from '../hooks/use-media-query';
import { PortalLayout } from '../components/portal/PortalLayout';
import { PortalDetailDesktop } from '../components/portal/PortalDetailDesktop';
import { PortalDetailMobile } from '../components/portal/PortalDetailMobile';
import type { LabeledRow } from '../lib/portal-status';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Skeleton } from '../components/ui/skeleton';

type Catalogs = {
    wasteType: Parameter[];
    measurementUnit: Parameter[];
    pickupFrequency: Parameter[];
    vehicleType: Parameter[];
    approvalDocument: Parameter[];
};

const PAYMENT_TERMS_LABEL: Record<WasteRequest['paymentTerms'], string> = {
    CONTADO: 'Anticipado',
    CREDITO: 'Crédito',
};

export const Route = createFileRoute('/portal_/$id')({
    beforeLoad: async ({ context }) => {
        await requireClientSession(context.queryClient);
    },
    component: PortalDetailPage,
});

function PortalDetailPage() {
    const { id } = Route.useParams();
    const queryClient = useQueryClient();
    const isDesktop = useIsPortalDesktop();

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

    const { data: catalogs } = useQuery({
        queryKey: ['client-portal-waste-request-catalogs', id],
        queryFn: () => apiClient.get<Catalogs>(`/api/client-portal/waste-requests/${id}/catalogs`),
        enabled: !!wasteRequest,
    });

    const { data: requests } = useQuery({
        queryKey: ['client-portal-waste-requests'],
        queryFn: () => apiClient.get<WasteRequest[]>('/api/client-portal/waste-requests'),
        enabled: isDesktop,
    });

    const { data: wasteTypeNames } = useQuery({
        queryKey: ['client-portal-waste-type-names'],
        queryFn: () => apiClient.get<WasteTypeNames>('/api/client-portal/waste-type-names'),
        enabled: isDesktop,
    });

    const respond = useMutation({
        mutationFn: (body: ClientRespondWasteRequest) =>
            apiClient.post<WasteRequest>(`/api/client-portal/waste-requests/${id}/respond`, body),
        onSuccess: async () => {
            toast.success('Respuesta registrada.');
            await queryClient.invalidateQueries({ queryKey: requestQueryKey });
            await queryClient.invalidateQueries({ queryKey: ['client-portal-waste-requests'] });
        },
        onError: (err) => toast.error((err as ApiError).message ?? 'No se pudo registrar la respuesta.'),
    });

    if (error) {
        return (
            <PortalLayout title="Detalle de solicitud" width={isDesktop ? 'wide' : 'narrow'}>
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudo cargar la solicitud.'}
                    </AlertDescription>
                </Alert>
            </PortalLayout>
        );
    }

    if (!wasteRequest) {
        return (
            <PortalLayout title="Detalle de solicitud" width={isDesktop ? 'wide' : 'narrow'}>
                <div className="flex flex-col gap-4">
                    <Skeleton className="h-24 w-full rounded-lg" />
                    <Skeleton className="h-16 w-full rounded-lg" />
                    <Skeleton className="h-40 w-full rounded-lg" />
                </div>
            </PortalLayout>
        );
    }

    const catalogName = (list: Parameter[] | undefined, parameterId: string | null) =>
        parameterId ? (list?.find((p) => p.id === parameterId)?.name ?? null) : null;

    const keepFilled = (rows: { label: string; value: string | null }[]): LabeledRow[] =>
        rows.filter((row): row is LabeledRow => !!row.value);

    const itemRows: LabeledRow[] = wasteRequest.items.map((item) => ({
        label: catalogName(catalogs?.wasteType, item.wasteTypeId) ?? 'Residuo',
        value: `${item.approximateQuantity} ${
            catalogName(catalogs?.measurementUnit, item.measurementUnitId) ?? ''
        }`.trim(),
    }));

    const pickupRows: LabeledRow[] = [
        {
            label: 'Frecuencia',
            value: catalogName(catalogs?.pickupFrequency, wasteRequest.pickupFrequencyId) ?? '—',
        },
        {
            label: 'Ciudad',
            value:
                [wasteRequest.pickupCity, wasteRequest.pickupDepartment].filter(Boolean).join(', ') ||
                '—',
        },
        { label: 'Dirección', value: wasteRequest.pickupAddress ?? '—' },
        ...keepFilled([
            {
                label: 'Fecha de recolección',
                value: wasteRequest.scheduledPickupDate
                    ? formatDateOnly(wasteRequest.scheduledPickupDate)
                    : null,
            },
            { label: 'Conductor', value: wasteRequest.scheduledDriverName },
        ]),
    ];

    const quoteRows = keepFilled([
        { label: 'Forma de pago', value: PAYMENT_TERMS_LABEL[wasteRequest.paymentTerms] },
        { label: 'Vehículo', value: catalogName(catalogs?.vehicleType, wasteRequest.vehicleTypeId) },
        { label: 'Viajes', value: wasteRequest.tripsCount !== null ? String(wasteRequest.tripsCount) : null },
        {
            label: 'Valor tarifa',
            value:
                wasteRequest.tariffValue !== null && wasteRequest.tariffValue !== wasteRequest.quotedValue
                    ? portalCurrency.format(wasteRequest.tariffValue)
                    : null,
        },
    ]);

    const approvalDocuments = (catalogs?.approvalDocument ?? [])
        .map((p) => ({
            label: p.name,
            url: typeof p.attributes?.url === 'string' ? (p.attributes.url as string) : null,
        }))
        .filter((d): d is { label: string; url: string } => !!d.url);

    const viewProps = {
        wasteRequest,
        requests: requests ?? [],
        wasteTypeNames,
        documents,
        approvalDocuments,
        itemRows,
        pickupRows,
        quoteRows,
        responding: respond.isPending,
        onAccept: () => respond.mutate({ decision: 'ACEPTADA_CLIENTE' }),
        onReject: (reason: string) => respond.mutate({ decision: 'RECHAZADA_CLIENTE', reason }),
    };

    return isDesktop ? <PortalDetailDesktop {...viewProps} /> : <PortalDetailMobile {...viewProps} />;
}
