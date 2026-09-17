import { createFileRoute, useNavigate, redirect } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Pencil, ShieldAlert } from 'lucide-react';
import type { WasteRequest } from '@repo/shared';
import { apiClient } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { AppLayout } from '../components/AppLayout';
import { WasteRequestEditForm } from '../components/forms/WasteRequestEditForm';
import { Skeleton } from '../components/ui/skeleton';
import { isBrowserOffline } from '../lib/offline';

export const Route = createFileRoute('/waste-requests_/$id/edit')({
    beforeLoad: async ({ context }) => {
        if (isBrowserOffline()) throw redirect({ to: '/waste-requests' });
        await requirePermission(context.queryClient, 'wasteRequest', 'update');
    },
    component: EditWasteRequestPage,
});

function EditWasteRequestPage() {
    const { id } = Route.useParams();
    const navigate = useNavigate();
    const { role, memberId } = usePermissions();

    const { data: wasteRequest, isPending } = useQuery({
        queryKey: ['waste-request', id],
        queryFn: () => apiClient.get<WasteRequest>(`/api/waste-requests/${id}`),
    });

    const canEdit =
        !!wasteRequest &&
        ((role?.split(',').includes('admin') ?? false) || wasteRequest.assignedMember?.id === memberId);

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
                    ) : !canEdit ? (
                        <div className="flex flex-col items-center gap-2 rounded-lg border border-border p-8 text-center">
                            <ShieldAlert className="size-8 text-muted-foreground" />
                            <p className="text-sm font-medium text-foreground">
                                No tienes permiso para editar esta solicitud.
                            </p>
                            <p className="text-sm text-muted-foreground">
                                Solo el comercial asignado o un administrador pueden modificarla.
                            </p>
                        </div>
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
