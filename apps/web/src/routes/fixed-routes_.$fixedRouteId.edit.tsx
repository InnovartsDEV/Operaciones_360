import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { isBrowserOffline } from '../lib/offline';
import { useQuery } from '@tanstack/react-query';
import type { FixedRoute } from '@repo/shared';
import { AlertCircle, Route as RouteIcon } from 'lucide-react';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { AppLayout } from '../components/AppLayout';
import { FixedRouteForm, schedulingKeys } from '../features/tms/scheduling';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Skeleton } from '../components/ui/skeleton';

export const Route = createFileRoute('/fixed-routes_/$fixedRouteId/edit')({
    beforeLoad: async ({ context }) => {
        if (isBrowserOffline()) throw redirect({ to: '/fixed-routes' });
        await requirePermission(context.queryClient, 'fixedRoute', 'update');
    },
    component: EditFixedRoutePage,
});

function EditFixedRoutePage() {
    const { fixedRouteId } = Route.useParams();
    const navigate = useNavigate();

    const {
        data: fixedRoute,
        isPending,
        error,
    } = useQuery({
        queryKey: [...schedulingKeys.fixedRoutes(), fixedRouteId] as const,
        queryFn: () => apiClient.get<FixedRoute>(`/api/route-templates/${fixedRouteId}`),
    });

    function goBack() {
        navigate({ to: '/fixed-routes' });
    }

    return (
        <AppLayout
            breadcrumbs={[
                { label: 'Inicio', to: '/organizations' },
                { label: 'Rutas fijas', to: '/fixed-routes' },
                { label: 'Editar ruta fija' },
            ]}
        >
            <div className="mx-auto w-full max-w-3xl">
                <header className="flex flex-col gap-2">
                    <div className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <RouteIcon className="size-6" />
                    </div>
                    <h1 className="text-2xl font-semibold text-foreground">Editar ruta fija</h1>
                    <p className="text-sm text-muted-foreground">
                        Modifica el vehículo, los días y los clientes de la ruta.
                    </p>
                </header>

                <div className="mt-6">
                    {isPending && (
                        <div className="flex flex-col gap-2">
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-32 w-full" />
                        </div>
                    )}
                    {!!error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(error as ApiError).message ?? 'No se pudo cargar la ruta fija.'}
                            </AlertDescription>
                        </Alert>
                    )}
                    {fixedRoute && <FixedRouteForm fixedRoute={fixedRoute} onDone={goBack} />}
                </div>
            </div>
        </AppLayout>
    );
}
