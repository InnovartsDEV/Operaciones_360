import { Link, getRouteApi } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { AuthLayout } from '../../../../components/AuthLayout';
import { ClientRegisterForm } from '../components/ClientRegisterForm';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Skeleton } from '../../../../components/ui/skeleton';

const routeApi = getRouteApi('/portal_/registro_/$slug');

type RegistrationOrganization = { name: string; slug: string; logoUrl: string | null };



export function OrganizationRegisterPage() {
    const { slug } = routeApi.useParams();
    const { data, error, isPending } = useQuery({
        queryKey: ['client-portal-registration', slug],
        queryFn: () =>
            apiClient.get<RegistrationOrganization>(`/api/customer-portal/register/${encodeURIComponent(slug)}`),
        retry: false,
    });

    if (data) return <ClientRegisterForm slug={data.slug} organizationName={data.name} />;

    return (
        <AuthLayout>
            {isPending ? (
                <Skeleton className="h-40 w-full" />
            ) : (
                <div className="flex flex-col gap-4">
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(error as ApiError | null)?.message ?? 'Este enlace de registro no está disponible.'}
                        </AlertDescription>
                    </Alert>
                    <Link to="/login" className="text-center text-sm text-primary hover:underline">
                        Ir a iniciar sesión
                    </Link>
                </div>
            )}
        </AuthLayout>
    );
}
