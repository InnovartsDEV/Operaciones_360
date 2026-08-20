import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import type { WasteRequest } from '@repo/shared';
import { apiClient } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { AppLayout } from '../components/AppLayout';
import { WasteRequestEditForm } from '../components/forms/WasteRequestEditForm';
import { Skeleton } from '../components/ui/skeleton';

export const Route = createFileRoute('/waste-requests_/$id/edit')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'wasteRequest', 'update');
    },
    component: EditWasteRequestPage,
});

function EditWasteRequestPage() {
    const { id } = Route.useParams();
    const navigate = useNavigate();

    const { data: wasteRequest, isPending } = useQuery({
        queryKey: ['waste-request', id],
        queryFn: () => apiClient.get<WasteRequest>(`/api/waste-requests/${id}`),
    });

    return (
        <AppLayout
            breadcrumbs={[
                { label: 'Inicio', to: '/organizations' },
                { label: 'Solicitudes de recolección', to: '/waste-requests' },
                { label: 'Editar solicitud' },
            ]}
        >
            <div className="mx-auto w-full max-w-3xl">
                <header className="flex flex-col gap-2">
                    <div className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Pencil className="size-6" />
                    </div>
                    <h1 className="text-2xl font-semibold text-foreground">
                        Editar solicitud de recolección
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Actualiza los datos del solicitante, los residuos y el transporte. Los datos
                        del cliente y el estado no se modifican desde aquí.
                    </p>
                </header>

                <div className="mt-6">
                    {isPending || !wasteRequest ? (
                        <Skeleton className="h-96 w-full" />
                    ) : (
                        <WasteRequestEditForm
                            wasteRequestId={id}
                            wasteRequest={wasteRequest}
                            onDone={() => navigate({ to: '/waste-requests' })}
                        />
                    )}
                </div>
            </div>
        </AppLayout>
    );
}
