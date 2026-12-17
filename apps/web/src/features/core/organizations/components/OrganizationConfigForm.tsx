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
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { Checkbox } from '../../../../components/ui/checkbox';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Label } from '../../../../components/ui/label';
import { cn } from '@/lib/utils';
import { OrganizationReadinessPanel } from './OrganizationReadinessPanel';

function OptionRow({
    id,
    label,
    description,
    checked,
    disabled,
    badge,
    onChange,
}: {
    id: string;
    label: string;
    description: string;
    checked: boolean;
    disabled?: boolean;
    badge?: string;
    onChange: (checked: boolean) => void;
}) {
    return (
        <div
            className={cn(
                'flex items-start gap-3 rounded-lg border p-3 transition-colors',
                checked ? 'border-primary/30 bg-primary/5' : 'border-border bg-background',
                disabled ? 'opacity-80' : 'hover:bg-muted/50',
            )}
        >
            <Checkbox
                id={id}
                className="mt-0.5"
                checked={checked}
                disabled={disabled}
                aria-describedby={`${id}-description`}
                onCheckedChange={(value) => onChange(value === true)}
            />
            <div className="grid min-w-0 gap-1">
                <div className="flex flex-wrap items-center gap-2">
                    <Label htmlFor={id} className={cn(!disabled && 'cursor-pointer')}>
                        {label}
                    </Label>
                    {badge && (
                        <Badge variant="outline" className="h-auto py-0.5 font-normal whitespace-normal">
                            {badge}
                        </Badge>
                    )}
                </div>
                <p id={`${id}-description`} className="text-xs leading-relaxed text-muted-foreground">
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

    const companionSource = new Map<OrganizationModuleCode, OrganizationModuleCode>();
    for (const code of modules) {
        for (const companion of MODULES_TURNED_ON_WITH[code] ?? []) {
            if (companion !== code) companionSource.set(companion, code);
        }
    }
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
                queryClient.invalidateQueries({ queryKey: ['organization-readiness'] }),
                queryClient.invalidateQueries({ queryKey: organizationModulesQueryKey(organization.id) }),
            ]),
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate();
    }

    return (
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
            <DialogHeader className="shrink-0 gap-1 border-b px-4 pt-4 pr-12 pb-3">
                <DialogTitle>Configurar {organization.name}</DialogTitle>
                <DialogDescription>Define qué módulos usa la organización.</DialogDescription>
            </DialogHeader>
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo guardar la configuración.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid items-start gap-4 md:grid-cols-2">
                    {ORGANIZATION_MODULE_GROUPS.map((group) => {
                        const options = MODULE_OPTIONS.filter(({ code }) => group.modules.includes(code));
                        if (options.length === 0) return null;
                        const activeInGroup = options.filter(({ code }) => modules.includes(code)).length;
                        return (
                            <fieldset key={group.key} className="min-w-0 rounded-xl border border-border p-3">
                                <legend className="flex items-center gap-2 px-1 text-sm font-medium">
                                    {group.label}
                                    <span className="text-xs font-normal text-muted-foreground">
                                        {activeInGroup}/{options.length}
                                    </span>
                                </legend>
                                <div className="grid gap-2 pt-1">
                                    {options.map(({ code, description, required }) => {
                                        const companionOf = companionSource.get(code);
                                        return (
                                            <OptionRow
                                                key={code}
                                                id={`module-${code}`}
                                                label={ORGANIZATION_MODULE_LABELS[code]}
                                                description={description}
                                                badge={
                                                    required
                                                        ? 'Siempre activo'
                                                        : companionOf
                                                          ? `Incluido con ${ORGANIZATION_MODULE_LABELS[companionOf]}`
                                                          : undefined
                                                }
                                                checked={modules.includes(code)}
                                                disabled={required || !!companionOf}
                                                onChange={(checked) =>
                                                    setModules((current) =>
                                                        checked
                                                            ? withCompanionModules([...current, code])
                                                            : current.filter((item) => item !== code),
                                                    )
                                                }
                                            />
                                        );
                                    })}
                                </div>
                            </fieldset>
                        );
                    })}
                </div>
                <OrganizationReadinessPanel organizationId={organization.id} scope="admin" canLoadCatalogs />
            </div>
            {turnedOff.length > 0 && (
                <div className="shrink-0 px-4 pb-3">
                    <Alert>
                        <TriangleAlert />
                        <AlertDescription>
                            <p>
                                Al guardar, los usuarios de {organization.name} pierden acceso a:{' '}
                                {turnedOff.map((code) => ORGANIZATION_MODULE_LABELS[code]).join(', ')}. Los datos no
                                se borran y vuelven a aparecer si activas el módulo de nuevo.
                            </p>
                        </AlertDescription>
                    </Alert>
                </div>
            )}
            <DialogFooter className="mx-0 mb-0 shrink-0 items-center rounded-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:justify-between sm:rounded-b-xl">
                <p className="text-xs text-muted-foreground">
                    {modules.length} de {MODULE_OPTIONS.length} módulos activos
                </p>
                <div className="flex flex-col-reverse gap-2 sm:flex-row">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending || !isOnline || !modulesChanged}>
                        {save.isPending ? 'Guardando…' : 'Guardar'}
                    </Button>
                </div>
            </DialogFooter>
        </form>
    );
}
