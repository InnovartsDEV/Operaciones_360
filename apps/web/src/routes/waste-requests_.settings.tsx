import { createFileRoute, redirect } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { UpdateWasteRequestNotificationSettings } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { requirePermission } from '../lib/route-guards';
import { apiClient, ApiError } from '../lib/api-client';
import { AppLayout } from '../components/AppLayout';
import {
    WasteRequestNotificationSettingsForm,
    wasteRequestNotificationSettingsQueryKey,
} from '../components/forms/WasteRequestNotificationSettingsForm';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Skeleton } from '../components/ui/skeleton';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/card';
import { OfflineOrSkeleton } from '../components/pwa/OfflineOrSkeleton';
import { isBrowserOffline } from '../lib/offline';

export const Route = createFileRoute('/waste-requests_/settings')({
    beforeLoad: async ({ context }) => {
        if (isBrowserOffline()) throw redirect({ to: '/waste-requests' });
        await requirePermission(context.queryClient, 'wasteRequest', 'manageNotificationSettings');
    },
    component: WasteRequestNotificationSettingsPage,
});

function WasteRequestNotificationSettingsPage() {
    const {
        data: settings,
        isPending,
        error,
    } = useQuery({
        queryKey: wasteRequestNotificationSettingsQueryKey,
        queryFn: () =>
            apiClient.get<UpdateWasteRequestNotificationSettings>(
                '/api/waste-requests/notification-settings',
            ),
    });

    return (
        <AppLayout
            breadcrumbs={[
                { label: 'Inicio', to: '/organizations' },
                { label: 'Solicitudes de recolección', to: '/waste-requests' },
                { label: 'Notificaciones' },
            ]}
        >
            <div className="mx-auto w-full max-w-2xl">
                <Card>
                    <CardHeader>
                        <CardTitle>Notificaciones de validación de cliente</CardTitle>
                        <CardDescription>
                            Correos que reciben aviso cuando una solicitud queda bloqueada por un cliente
                            nuevo, para validarlo y crearlo en SIESA.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {error && (
                            <Alert variant="destructive">
                                <AlertCircle />
                                <AlertDescription>
                                    {(error as ApiError).message ?? 'No se pudieron cargar los correos.'}
                                </AlertDescription>
                            </Alert>
                        )}

                        {isPending && (
                            <OfflineOrSkeleton>
                                <div className="flex flex-col gap-2">
                                    <Skeleton className="h-20 w-full" />
                                    <Skeleton className="h-20 w-full" />
                                </div>
                            </OfflineOrSkeleton>
                        )}

                        {settings && <WasteRequestNotificationSettingsForm settings={settings} />}
                    </CardContent>
                </Card>
            </div>
        </AppLayout>
    );
}
