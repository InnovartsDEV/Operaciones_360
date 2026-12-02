import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    ORGANIZATION_MODULE_LABELS,
    type FleetSettings,
    type OrganizationModuleCode,
    type OrganizationModules,
} from '@repo/shared';
import { AlertCircle, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, type ApiError } from '../../lib/api-client';
import {
    FLEET_OPTIONS,
    MODULE_OPTIONS,
    organizationConfigQueryOptions,
    type OrganizationConfig,
} from '../../lib/organization-config';
import { organizationModulesQueryKey } from '../../lib/permissions';
import { schedulingKeys } from '../../features/scheduling/api/query-keys';
import { useOnlineStatus } from '../../hooks/use-online-status';
import { Alert, AlertDescription } from '../ui/alert';
import { Button } from '../ui/button';
import { Checkbox } from '../ui/checkbox';
import { DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Label } from '../ui/label';

function OptionRow({
    id,
    label,
    description,
    checked,
    disabled,
    onChange,
}: {
    id: string;
    label: string;
    description: string;
    checked: boolean;
    disabled?: boolean;
    onChange: (checked: boolean) => void;
}) {
    return (
        <div className="flex items-start gap-3">
            <Checkbox
                id={id}
                className="mt-0.5"
                checked={checked}
                disabled={disabled}
                aria-describedby={`${id}-description`}
                onCheckedChange={(value) => onChange(value === true)}
            />
            <div className="grid gap-1">
                <Label htmlFor={id}>{label}</Label>
                <p id={`${id}-description`} className="text-sm text-muted-foreground">
                    {description}
                </p>
            </div>
        </div>
    );
}

export function OrganizationConfigForm({
    organization,
    config,
    onDone,
}: {
    organization: { id: string; name: string };
    config: OrganizationConfig;
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [modules, setModules] = useState<OrganizationModuleCode[]>(() => [
        ...new Set<OrganizationModuleCode>(['TMS_CORE', ...config.modules]),
    ]);
    const [fleet, setFleet] = useState<FleetSettings>(config.fleet);

    const turnedOff = config.modules.filter((code) => !modules.includes(code));
    const modulesChanged = turnedOff.length > 0 || modules.some((code) => !config.modules.includes(code));
    const fleetChanged = FLEET_OPTIONS.some(({ key }) => fleet[key] !== config.fleet[key]);

    const save = useMutation({
        mutationFn: async () => {
            const base = `/api/admin/organizations/${organization.id}`;
            if (modulesChanged) await apiClient.put<OrganizationModules>(`${base}/modules`, { modules });
            if (fleetChanged) await apiClient.patch<FleetSettings>(`${base}/fleet-settings`, fleet);
        },
        onSuccess: () => {
            toast.success('Configuración de la organización actualizada.');
            onDone();
        },
        onSettled: () =>
            Promise.all([
                queryClient.invalidateQueries({
                    queryKey: organizationConfigQueryOptions(organization.id).queryKey,
                }),
                queryClient.invalidateQueries({ queryKey: organizationModulesQueryKey(organization.id) }),
                queryClient.invalidateQueries({ queryKey: schedulingKeys.fleetSettings() }),
            ]),
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>Configurar {organization.name}</DialogTitle>
                <DialogDescription>
                    Define qué módulos usa la organización y qué datos exige al registrar un vehículo.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-6">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo guardar la configuración.'}
                        </AlertDescription>
                    </Alert>
                )}
                <fieldset className="flex flex-col gap-4">
                    <legend className="mb-3 text-base font-medium">Módulos</legend>
                    {MODULE_OPTIONS.map(({ code, description, required }) => (
                        <OptionRow
                            key={code}
                            id={`module-${code}`}
                            label={ORGANIZATION_MODULE_LABELS[code]}
                            description={description}
                            checked={modules.includes(code)}
                            disabled={required}
                            onChange={(checked) =>
                                setModules((current) =>
                                    checked ? [...current, code] : current.filter((item) => item !== code),
                                )
                            }
                        />
                    ))}
                </fieldset>
                {turnedOff.length > 0 && (
                    <Alert>
                        <TriangleAlert />
                        <AlertDescription>
                            <p>Al guardar, los usuarios de {organization.name} pierden acceso a:</p>
                            <ul className="list-disc pl-5">
                                {MODULE_OPTIONS.filter(({ code }) => turnedOff.includes(code)).map((option) => (
                                    <li key={option.code}>
                                        {ORGANIZATION_MODULE_LABELS[option.code]}: {option.description}
                                    </li>
                                ))}
                            </ul>
                            <p>Los datos no se borran y vuelven a aparecer si activas el módulo de nuevo.</p>
                        </AlertDescription>
                    </Alert>
                )}
                <fieldset className="flex flex-col gap-4">
                    <legend className="mb-3 text-base font-medium">Datos obligatorios del vehículo</legend>
                    {FLEET_OPTIONS.map(({ key, label, description }) => (
                        <OptionRow
                            key={key}
                            id={`fleet-${key}`}
                            label={label}
                            description={description}
                            checked={fleet[key]}
                            onChange={(checked) => setFleet((current) => ({ ...current, [key]: checked }))}
                        />
                    ))}
                </fieldset>
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending || !isOnline || (!modulesChanged && !fleetChanged)}>
                        {save.isPending ? 'Guardando…' : 'Guardar'}
                    </Button>
                </div>
            </form>
        </>
    );
}
