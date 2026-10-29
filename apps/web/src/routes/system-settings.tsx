import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { SystemSettings } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { authClient } from '../lib/auth-client';
import { requireSuperAdmin } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { apiClient, ApiError } from '../lib/api-client';
import { AppLayout } from '../components/AppLayout';
import { SystemSettingsForm, systemSettingsQueryKey } from '../components/forms/SystemSettingsForm';
import { OrganizationBrandingForm } from '../components/forms/OrganizationBrandingForm';
import { Button } from '../components/ui/button';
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
    const { data: activeOrganization, isPending: orgPending } = authClient.useActiveOrganization();
    const { isSuperAdmin } = usePermissions();

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Parámetros del sistema' }]}>
            <div className="grid grid-cols-1 gap-6 2xl:grid-cols-2">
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

                <div className="flex flex-col gap-4">
                    {!orgPending && !activeOrganization && (
                        <div className="flex flex-col items-center gap-4 py-12 text-center">
                            <Alert>
                                <AlertCircle />
                                <AlertDescription>
                                    No tienes una organización activa. Elige una para personalizar su apariencia.
                                </AlertDescription>
                            </Alert>
                            <Button asChild>
                                <Link to="/organizations">Ir a organizaciones</Link>
                            </Button>
                        </div>
                    )}

                    {activeOrganization && <OrganizationBrandingForm />}

                    <p className="text-xs text-muted-foreground">
                        Solo los administradores de la organización pueden modificar la apariencia.
                        {isSuperAdmin && ' Como superadmin, ya cuentas con rol admin en la organización activa.'}
                    </p>
                </div>
            </div>
        </AppLayout>
    );
}
