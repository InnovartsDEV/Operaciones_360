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
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Label } from '../../../../components/ui/label';
import { Switch } from '../../../../components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../../../components/ui/tabs';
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
                'flex items-start gap-4 px-3 py-3 transition-colors',
                disabled ? 'bg-muted/20' : 'hover:bg-muted/40',
            )}
        >
            <div className="grid min-w-0 flex-1 gap-0.5">
                <div className="flex flex-wrap items-center gap-2">
                    <Label htmlFor={id} className={cn('text-sm', !disabled && 'cursor-pointer')}>
                        {label}
                    </Label>
                    {badge && (
                        <Badge variant="outline" className="h-auto px-1.5 py-0 text-[11px] font-normal whitespace-normal">
                            {badge}
                        </Badge>
                    )}
                </div>
                <p id={`${id}-description`} className="text-xs leading-relaxed text-muted-foreground">
                    {description}
                </p>
            </div>
            <Switch
                id={id}
                size="sm"
                checked={checked}
                disabled={disabled}
                aria-describedby={`${id}-description`}
                onCheckedChange={onChange}
                className="mt-0.5"
            />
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
    const [tab, setTab] = useState<'modules' | 'readiness'>('modules');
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
                <DialogDescription>
                    Activa los módulos que usa la organización y revisa qué falta para operar.
                </DialogDescription>
            </DialogHeader>
            <Tabs
                value={tab}
                onValueChange={(value) => setTab(value as 'modules' | 'readiness')}
                className="flex min-h-0 flex-1 flex-col gap-0"
            >
                <div className="shrink-0 border-b px-4">
                    <TabsList variant="line" className="h-10">
                        <TabsTrigger value="modules">Módulos</TabsTrigger>
                        <TabsTrigger value="readiness">Estado</TabsTrigger>
                    </TabsList>
                </div>
                <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
                    {save.error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(save.error as ApiError).message ?? 'No se pudo guardar la configuración.'}
                            </AlertDescription>
                        </Alert>
                    )}
                    <TabsContent value="modules" className="grid gap-3">
                        <div className="grid items-start gap-3 md:grid-cols-2">
                            {ORGANIZATION_MODULE_GROUPS.map((group) => {
                                const options = MODULE_OPTIONS.filter(({ code }) => group.modules.includes(code));
                                if (options.length === 0) return null;
                                const activeInGroup = options.filter(({ code }) => modules.includes(code)).length;
                                return (
                                    <fieldset
                                        key={group.key}
                                        className="min-w-0 overflow-hidden rounded-xl border border-border"
                                    >
                                        <legend className="sr-only">{group.label}</legend>
                                        <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/30 px-3 py-2">
                                            <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                                                {group.label}
                                            </h3>
                                            <span className="text-xs text-muted-foreground">
                                                {activeInGroup}/{options.length}
                                            </span>
                                        </div>
                                        <div className="divide-y divide-border">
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
                    </TabsContent>
                    <TabsContent value="readiness" className="grid gap-3">
                        <OrganizationReadinessPanel organizationId={organization.id} scope="admin" canLoadCatalogs />
                    </TabsContent>
                </div>
            </Tabs>
            {turnedOff.length > 0 && (
                <div className="shrink-0 border-t px-4 py-3">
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
