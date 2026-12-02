import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { ORGANIZATION_MODULE_LABELS } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { authClient } from '../lib/auth-client';
import type { ApiError } from '../lib/api-client';
import { FLEET_OPTIONS, MODULE_OPTIONS } from '../lib/organization-config';
import { organizationModulesQueryOptions, usePermissions } from '../lib/permissions';
import { requireOrgAdmin } from '../lib/route-guards';
import { useFleetSettings } from '../features/scheduling/api/hooks';
import { AppLayout } from '../components/AppLayout';
import { OfflineOrSkeleton } from '../components/pwa/OfflineOrSkeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Badge } from '../components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Skeleton } from '../components/ui/skeleton';

export const Route = createFileRoute('/my-company')({
    beforeLoad: async ({ context }) => {
        await requireOrgAdmin(context.queryClient);
    },
    component: MyCompanyPage,
});

type Item = { key: string; label: string; description: string; on: boolean };

function StatusCard({
    title,
    description,
    items,
    error,
    onLabel,
    offLabel,
}: {
    title: string;
    description: string;
    items: Item[] | undefined;
    error: Error | null;
    onLabel: string;
    offLabel: string;
}) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>{title}</CardTitle>
                <CardDescription>{description}</CardDescription>
            </CardHeader>
            <CardContent>
                {error && !items && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(error as ApiError).message ?? 'No se pudo cargar la configuración.'}
                        </AlertDescription>
                    </Alert>
                )}
                {!error && !items && (
                    <OfflineOrSkeleton>
                        <Skeleton className="h-32 w-full" />
                    </OfflineOrSkeleton>
                )}
                {items && (
                    <ul className="divide-y divide-border">
                        {items.map((item) => (
                            <li key={item.key} className="flex items-start justify-between gap-4 py-3">
                                <div className="grid min-w-0 gap-1">
                                    <span className="text-sm font-medium">{item.label}</span>
                                    <span className="text-sm text-muted-foreground">{item.description}</span>
                                </div>
                                <Badge variant={item.on ? 'default' : 'outline'}>{item.on ? onLabel : offLabel}</Badge>
                            </li>
                        ))}
                    </ul>
                )}
            </CardContent>
        </Card>
    );
}

function MyCompanyPage() {
    const { data: organization } = authClient.useActiveOrganization();
    const modules = useQuery({
        ...organizationModulesQueryOptions(organization?.id),
        enabled: !!organization?.id,
    });
    const fleet = useFleetSettings();
    const { isSuperAdmin } = usePermissions();

    const moduleItems = modules.data
        ? MODULE_OPTIONS.map(({ code, description }) => ({
              key: code,
              label: ORGANIZATION_MODULE_LABELS[code],
              description,
              on: modules.data.includes(code),
          }))
        : undefined;
    const fleetData = fleet.data;
    const fleetItems = fleetData
        ? FLEET_OPTIONS.map((option) => ({ ...option, on: fleetData[option.key] }))
        : undefined;

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Mi empresa' }]}>
            <div className="grid gap-1">
                <h1 className="text-2xl font-semibold text-foreground">{organization?.name ?? 'Mi empresa'}</h1>
                <p className="text-sm text-muted-foreground">
                    Esta configuración es de consulta.{' '}
                    {isSuperAdmin ? (
                        <>
                            Para cambiarla, ve a{' '}
                            <Link to="/companies" className="text-primary underline underline-offset-4">
                                Empresas
                            </Link>
                            .
                        </>
                    ) : (
                        'Para cambiarla, contacta al administrador de la plataforma.'
                    )}
                </p>
            </div>
            <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
                <StatusCard
                    title="Módulos"
                    description="Lo que tu empresa puede usar."
                    items={moduleItems}
                    error={modules.error}
                    onLabel="Activo"
                    offLabel="Inactivo"
                />
                <StatusCard
                    title="Datos obligatorios del vehículo"
                    description="Lo que se exige al registrar un vehículo o equipo."
                    items={fleetItems}
                    error={fleet.error}
                    onLabel="Obligatorio"
                    offLabel="Opcional"
                />
            </div>
        </AppLayout>
    );
}
