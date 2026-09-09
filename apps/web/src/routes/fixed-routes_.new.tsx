import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { isBrowserOffline } from '../lib/offline';
import { Route as RouteIcon } from 'lucide-react';
import { requirePermission } from '../lib/route-guards';
import { AppLayout } from '../components/AppLayout';
import { FixedRouteForm } from '../features/scheduling';

export const Route = createFileRoute('/fixed-routes_/new')({
    beforeLoad: async ({ context }) => {
        if (isBrowserOffline()) throw redirect({ to: '/fixed-routes' });
        await requirePermission(context.queryClient, 'fixedRoute', 'create');
    },
    component: NewFixedRoutePage,
});

function NewFixedRoutePage() {
    const navigate = useNavigate();

    return (
        <AppLayout
            breadcrumbs={[
                { label: 'Inicio', to: '/organizations' },
                { label: 'Rutas fijas', to: '/fixed-routes' },
                { label: 'Crear ruta fija' },
            ]}
        >
            <div className="mx-auto w-full max-w-3xl">
                <header className="flex flex-col gap-2">
                    <div className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <RouteIcon className="size-6" />
                    </div>
                    <h1 className="text-2xl font-semibold text-foreground">Crear ruta fija</h1>
                    <p className="text-sm text-muted-foreground">
                        Configura el vehículo, los días de la semana y los clientes de la ruta.
                    </p>
                </header>

                <div className="mt-6">
                    <FixedRouteForm onDone={() => navigate({ to: '/fixed-routes' })} />
                </div>
            </div>
        </AppLayout>
    );
}
