import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    MODULES_TURNED_ON_WITH,
    ORGANIZATION_MODULE_GROUPS,
    ORGANIZATION_MODULE_LABELS,
    withCompanionModules,
    type OrganizationModuleCode,
    type OrganizationModules,
} from '@repo/shared';
import { AlertCircle, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, type ApiError } from '../../../../lib/api-client';
import {
    MODULE_OPTIONS,
    organizationConfigQueryOptions,
    type OrganizationConfig,
} from '../lib/organization-config';
import { organizationModulesQueryKey } from '../../../../lib/permissions';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { Checkbox } from '../../../../components/ui/checkbox';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Label } from '../../../../components/ui/label';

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

    const lockedByCompanion = new Set<OrganizationModuleCode>(
        modules.flatMap((code) => [...(MODULES_TURNED_ON_WITH[code] ?? [])]),
    );
    const turnedOff = config.modules.filter((code) => !modules.includes(code));
    const modulesChanged = turnedOff.length > 0 || modules.some((code) => !config.modules.includes(code));

    const save = useMutation({
        mutationFn: () =>
            apiClient.put<OrganizationModules>(`/api/admin/organizations/${organization.id}/modules`, { modules }),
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
                    Define qué módulos usa la organización.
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
                {ORGANIZATION_MODULE_GROUPS.map((group) => {
                    const options = MODULE_OPTIONS.filter(({ code }) => group.modules.includes(code));
                    if (options.length === 0) return null;
                    return (
                        <fieldset key={group.key} className="flex flex-col gap-4">
                            <legend className="mb-3 text-base font-medium">{group.label}</legend>
                            {options.map(({ code, description, required }) => (
                                <OptionRow
                                    key={code}
                                    id={`module-${code}`}
                                    label={ORGANIZATION_MODULE_LABELS[code]}
                                    description={description}
                                    checked={modules.includes(code)}
                                    disabled={required || lockedByCompanion.has(code)}
                                    onChange={(checked) =>
                                        setModules((current) =>
                                            checked
                                                ? withCompanionModules([...current, code])
                                                : current.filter((item) => item !== code),
                                        )
                                    }
                                />
                            ))}
                        </fieldset>
                    );
                })}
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
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending || !isOnline || !modulesChanged}>
                        {save.isPending ? 'Guardando…' : 'Guardar'}
                    </Button>
                </div>
            </form>
        </>
    );
}
