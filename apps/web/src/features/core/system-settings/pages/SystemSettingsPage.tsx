import { useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { SystemSettings } from '@repo/shared';
import { AlertCircle, ShieldCheck, LogIn, Palette } from 'lucide-react';
import { authClient } from '../../../../lib/auth-client';
import { usePermissions } from '../../../../lib/permissions';
import { isOrgAdmin } from '../../../../lib/roles';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { AppLayout } from '../../../../components/AppLayout';
import {
    LoginCustomizationForm,
    SecuritySettingsForm,
    systemSettingsQueryKey,
} from '../components/SystemSettingsForm';
import { OrganizationBrandingForm } from '../../organizations/components/OrganizationBrandingForm';
import { Button } from '../../../../components/ui/button';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../../../components/ui/tabs';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';

export function SystemSettingsPage() {
    const { isSuperAdmin, role } = usePermissions();
    const canManageSystem = isSuperAdmin;
    const canManageAppearance = isSuperAdmin || isOrgAdmin(role);

    const [selectedTab, setSelectedTab] = useState<string | null>(null);
    const initialTab = canManageSystem ? 'security' : 'appearance';
    const activeTab = selectedTab ?? initialTab;

    const {
        data: settings,
        isPending,
        error,
    } = useQuery({
        queryKey: systemSettingsQueryKey,
        queryFn: () => apiClient.get<SystemSettings>('/api/admin/system-settings'),
        enabled: canManageSystem,
    });
    const { data: activeOrganization, isPending: orgPending } = authClient.useActiveOrganization();

    const renderSettings = (form: (settings: SystemSettings) => ReactNode) => (
        <>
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
            {settings && form(settings)}
        </>
    );

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Parámetros del sistema' }]}>
            <div>
                <h1 className="text-2xl font-semibold text-foreground">Parámetros del sistema</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    Reglas de seguridad de la plataforma, personalización del inicio de sesión y
                    apariencia de la organización activa.
                </p>
            </div>

            <Tabs value={activeTab} onValueChange={setSelectedTab} className="mt-2 flex flex-col gap-6">
                <TabsList variant="line">
                    {canManageSystem && (
                        <TabsTrigger value="security">
                            <ShieldCheck />
                            Seguridad
                        </TabsTrigger>
                    )}
                    {canManageSystem && (
                        <TabsTrigger value="login">
                            <LogIn />
                            Personalización de inicio de sesión
                        </TabsTrigger>
                    )}
                    {canManageAppearance && (
                        <TabsTrigger value="appearance">
                            <Palette />
                            Apariencia de la organización
                        </TabsTrigger>
                    )}
                </TabsList>

                {canManageSystem && (
                    <TabsContent value="security" className="flex flex-col gap-4">
                        <p className="text-sm text-muted-foreground">
                            Reglas de seguridad aplicadas a toda la plataforma, sin importar organización.
                        </p>
                        {renderSettings((value) => <SecuritySettingsForm settings={value} />)}
                    </TabsContent>
                )}

                {canManageSystem && (
                    <TabsContent value="login" className="flex flex-col gap-4">
                        {renderSettings((value) => <LoginCustomizationForm settings={value} />)}
                    </TabsContent>
                )}

                {canManageAppearance && (
                    <TabsContent value="appearance" className="flex flex-col gap-4">
                        {!orgPending && !activeOrganization && (
                            <div className="flex flex-col items-center gap-4 py-12 text-center">
                                <Alert>
                                    <AlertCircle />
                                    <AlertDescription>
                                        No tienes una organización activa. Elige una para personalizar su
                                        apariencia.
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
                            {isSuperAdmin &&
                                ' Como superadministrador, ya cuentas con rol de administrador en la organización activa.'}
                        </p>
                    </TabsContent>
                )}
            </Tabs>
        </AppLayout>
    );
}
