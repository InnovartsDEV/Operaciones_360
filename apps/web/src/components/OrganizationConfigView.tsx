import { useQuery } from '@tanstack/react-query';
import { ORGANIZATION_MODULE_LABELS } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import type { ApiError } from '../lib/api-client';
import { FLEET_OPTIONS, MODULE_OPTIONS } from '../lib/organization-config';
import { organizationModulesQueryOptions } from '../lib/permissions';
import { useFleetSettings } from '../features/scheduling/api/hooks';
import { Alert, AlertDescription } from './ui/alert';
import { Badge } from './ui/badge';
import { DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Skeleton } from './ui/skeleton';

type Item = { key: string; label: string; description: string; on: boolean };

function StatusList({
    title,
    items,
    error,
    onLabel,
    offLabel,
}: {
    title: string;
    items: Item[] | undefined;
    error: Error | null;
    onLabel: string;
    offLabel: string;
}) {
    return (
        <section className="grid gap-2">
            <h3 className="text-base font-medium">{title}</h3>
            {error && !items && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudo cargar la configuración.'}
                    </AlertDescription>
                </Alert>
            )}
            {!error && !items && <Skeleton className="h-32 w-full" />}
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
        </section>
    );
}

export function OrganizationConfigView({ organization }: { organization: { id: string; name: string } }) {
    const modules = useQuery(organizationModulesQueryOptions(organization.id));
    const fleet = useFleetSettings();
    const fleetData = fleet.data;

    return (
        <>
            <DialogHeader>
                <DialogTitle>Configuración de {organization.name}</DialogTitle>
                <DialogDescription>
                    Solo de consulta. Para cambiarla, contacta al administrador de la plataforma.
                </DialogDescription>
            </DialogHeader>
            <StatusList
                title="Módulos"
                items={modules.data && MODULE_OPTIONS.map(({ code, description }) => ({
                    key: code,
                    label: ORGANIZATION_MODULE_LABELS[code],
                    description,
                    on: modules.data.includes(code),
                }))}
                error={modules.error}
                onLabel="Activo"
                offLabel="Inactivo"
            />
            <StatusList
                title="Datos obligatorios del vehículo"
                items={fleetData && FLEET_OPTIONS.map((option) => ({ ...option, on: fleetData[option.key] }))}
                error={fleet.error}
                onLabel="Obligatorio"
                offLabel="Opcional"
            />
        </>
    );
}
