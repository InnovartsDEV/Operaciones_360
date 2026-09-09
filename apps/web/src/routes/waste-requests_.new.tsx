import { createFileRoute, useNavigate, redirect } from '@tanstack/react-router';
import { ClipboardList } from 'lucide-react';
import { requirePermission } from '../lib/route-guards';
import { AppLayout } from '../components/AppLayout';
import { WasteRequestForm } from '../components/forms/WasteRequestForm';
import { prefetchWasteRequestCatalogs } from '../lib/waste-request-catalogs';
import { isBrowserOffline } from '../lib/offline';

export const Route = createFileRoute('/waste-requests_/new')({
    beforeLoad: async ({ context }) => {

        if (isBrowserOffline()) throw redirect({ to: '/waste-requests' });
        await requirePermission(context.queryClient, 'wasteRequest', 'create');
    },
    loader: ({ context }) => prefetchWasteRequestCatalogs(context.queryClient),
    component: NewWasteRequestPage,
});

function NewWasteRequestPage() {
    const navigate = useNavigate();

    return (
        <AppLayout
            breadcrumbs={[
                { label: 'Inicio', to: '/organizations' },
                { label: 'Solicitudes de recolección', to: '/waste-requests' },
                { label: 'Nueva solicitud' },
            ]}
        >
            <div className="mx-auto w-full max-w-3xl">
                <header className="flex flex-col gap-2">
                    <div className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <ClipboardList className="size-6" />
                    </div>
                    <h1 className="text-2xl font-semibold text-foreground">Nueva solicitud de recolección</h1>
                    <p className="text-sm text-muted-foreground">
        Completa los pasos en orden. Necesitarás el documento del solicitante y, si es cliente nuevo, los soportes exigidos por el área comercial.
                    </p>
                </header>

                <div className="mt-6">
                    <WasteRequestForm
                        chrome="standalone"
                        doneLabel="Volver al listado"
                        onDone={() => navigate({ to: '/waste-requests' })}
                    />
                </div>
            </div>
        </AppLayout>
    );
}