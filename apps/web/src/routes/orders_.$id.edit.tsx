import { createFileRoute, useNavigate, redirect } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Pencil, ShieldAlert } from 'lucide-react';
import type { WasteRequest } from '@repo/shared';
import { ApiError, apiClient } from '../lib/api-client';
import { Alert, AlertDescription } from '../components/ui/alert';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { AppLayout } from '../components/AppLayout';
import { WasteRequestEditForm } from '../components/forms/WasteRequestEditForm';
import { Skeleton } from '../components/ui/skeleton';
import { isBrowserOffline } from '../lib/offline';
import { useBusinessTerms } from '../lib/business-terms';

export const Route = createFileRoute('/orders_/$id/edit')({
    beforeLoad: async ({ context }) => {
        if (isBrowserOffline()) throw redirect({ to: '/orders' });
        await requirePermission(context.queryClient, 'wasteRequest', 'update');
    },
    component: EditWasteRequestPage,
});

function EditWasteRequestPage() {
    const { id } = Route.useParams();
    const navigate = useNavigate();
    const { role, memberId } = usePermissions();
    const terms = useBusinessTerms();

    const {
        data: cachedWasteRequest,
        isFetchedAfterMount,
        isError,
        error,
    } = useQuery({
        queryKey: ['waste-request', id],
        queryFn: () => apiClient.get<WasteRequest>(`/api/waste-requests/${id}`),
        refetchOnMount: 'always',
        staleTime: 0,
    });
    const wasteRequest = isFetchedAfterMount && !isError ? cachedWasteRequest : undefined;

    const canEdit =
        !!wasteRequest &&
        ((role?.split(',').includes('admin') ?? false) || wasteRequest.assignedMember?.id === memberId);

    return (
        <AppLayout
            breadcrumbs={[
                { label: 'Inicio', to: '/organizations' },
                { label: terms.requests, to: '/orders' },
                { label: 'Editar solicitud' },
            ]}
        >
            <div className="mx-auto w-full max-w-6xl">
                <header className="flex flex-col gap-2">
                    <div className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Pencil className="size-6" />
                    </div>
                    <h1 className="text-2xl font-semibold text-foreground">
                        {terms.editRequest}
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        {terms.editRequestHint} Los datos del cliente y el estado no se modifican
                        desde aquí.
                    </p>
                </header>

                <div className="mt-6">
                    {isError ? (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(error as ApiError).message ?? 'No se pudo cargar la solicitud. Revisa tu conexión.'}
                            </AlertDescription>
                        </Alert>
                    ) : !wasteRequest ? (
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
                            onDone={() => navigate({ to: '/orders' })}
                        />
                    )}
                </div>
            </div>
        </AppLayout>
    );
}
