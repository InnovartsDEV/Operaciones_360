import { useNavigate, getRouteApi } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { DisposalSite } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { useBusinessTerms } from '../../../../lib/business-terms';
import { AppLayout } from '../../../../components/AppLayout';
import { DisposalSiteForm, disposalSitesQueryKey } from '../components/DisposalSiteForm';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Skeleton } from '../../../../components/ui/skeleton';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';

const routeApi = getRouteApi('/disposal-sites_/$disposalSiteId/edit');

export function EditDisposalSitePage() {
    const { disposalSiteId } = routeApi.useParams();
    const navigate = useNavigate();
    const terms = useBusinessTerms();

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
                { label: terms.sitesTitle, to: '/disposal-sites' },
                { label: terms.wasteEnabled ? 'Editar sitio' : 'Editar lugar' },
            ]}
        >
            <header className="flex flex-col gap-1">
                <h1 className="text-2xl font-semibold text-foreground">Editar {terms.site}</h1>
                <p className="text-sm text-muted-foreground">Modifica los datos del {terms.site}.</p>
            </header>

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-2">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-64 w-full" />
                    </div>
                </OfflineOrSkeleton>
            )}
            {!!error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? `No se pudo cargar el ${terms.wasteEnabled ? 'sitio' : terms.site}.`}
                    </AlertDescription>
                </Alert>
            )}
            {site && <DisposalSiteForm site={site} onDone={goBack} />}
        </AppLayout>
    );
}
