import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { SystemSettings } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { requireSuperAdmin } from '../lib/route-guards';
import { apiClient, ApiError } from '../lib/api-client';
import { AppLayout } from '../components/AppLayout';
import { SystemSettingsForm, systemSettingsQueryKey } from '../components/forms/SystemSettingsForm';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Skeleton } from '../components/ui/skeleton';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/card';
import { OfflineOrSkeleton } from '../components/pwa/OfflineOrSkeleton';

export const Route = createFileRoute('/system-settings')({
    beforeLoad: async ({ context }) => {
        await requireSuperAdmin(context.queryClient);
    },
    component: SystemSettingsPage,
});

function SystemSettingsPage() {
    const {
        data: settings,
        isPending,
        error,
    } = useQuery({
        queryKey: systemSettingsQueryKey,
        queryFn: () => apiClient.get<SystemSettings>('/api/admin/system-settings'),
    });

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Parámetros del sistema' }]}>
            <div className="mx-auto w-full max-w-2xl">
                <Card>
                    <CardHeader>
                        <CardTitle>Parámetros generales del sistema</CardTitle>
                        <CardDescription>
                            Reglas de seguridad aplicadas a toda la plataforma, sin importar organización.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {error && (
                            <Alert variant="destructive">
                                <AlertCircle />
                                <AlertDescription>
                                    {(error as ApiError).message ?? 'No se pudieron cargar los parámetros.'}
                                </AlertDescription>
                            </Alert>
                        )}

                        {isPending && (
                            <OfflineOrSkeleton>
                                <div className="flex flex-col gap-2">
                                    <Skeleton className="h-10 w-full" />
                                    <Skeleton className="h-10 w-full" />
                                </div>
                            </OfflineOrSkeleton>
                        )}

                        {settings && <SystemSettingsForm settings={settings} />}
                    </CardContent>
                </Card>
            </div>
        </AppLayout>
    );
}
