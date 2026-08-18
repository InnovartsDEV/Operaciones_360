import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { DisposalSite } from '@repo/shared';
import { AlertCircle, Factory } from 'lucide-react';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { AppLayout } from '../components/AppLayout';
import { DisposalSiteForm, disposalSitesQueryKey } from '../components/forms/DisposalSiteForm';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Skeleton } from '../components/ui/skeleton';

export const Route = createFileRoute('/disposal-sites_/$disposalSiteId/edit')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'disposalSite', 'update');
    },
    component: EditDisposalSitePage,
});

function EditDisposalSitePage() {
    const { disposalSiteId } = Route.useParams();
    const navigate = useNavigate();

    const {
        data: site,
        isPending,
        error,
    } = useQuery({
        queryKey: [...disposalSitesQueryKey, disposalSiteId] as const,
        queryFn: () => apiClient.get<DisposalSite>(`/api/disposal-sites/${disposalSiteId}`),
    });

    function goBack() {
        navigate({ to: '/disposal-sites' });
    }

    return (
        <AppLayout
            breadcrumbs={[
                { label: 'Inicio', to: '/organizations' },
                { label: 'Celdas de disposición', to: '/disposal-sites' },
                { label: 'Editar sitio' },
            ]}
        >
            <div className="mx-auto w-full max-w-3xl">
                <header className="flex flex-col gap-2">
                    <div className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Factory className="size-6" />
                    </div>
                    <h1 className="text-2xl font-semibold text-foreground">Editar sitio de disposición</h1>
                    <p className="text-sm text-muted-foreground">Modifica los datos del sitio de disposición.</p>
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
                                {(error as ApiError).message ?? 'No se pudo cargar el sitio.'}
                            </AlertDescription>
                        </Alert>
                    )}
                    {site && <DisposalSiteForm site={site} onDone={goBack} />}
                </div>
            </div>
        </AppLayout>
    );
}
