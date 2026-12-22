import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    ORGANIZATION_MODULE_LABELS,
    ORGANIZATION_MODULES,
    customStatement,
    isPermissionInEnabledModules,
    moduleForPermission,
    type OrganizationModuleCode,
    type Role,
} from '@repo/shared';
import { AlertCircle, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { authClient } from '../../../../lib/auth-client';
import { apiClient } from '../../../../lib/api-client';
import { organizationModulesQueryOptions } from '../../../../lib/permissions';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Switch } from '../../../../components/ui/switch';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

export const RESOURCE_LABELS: Record<string, string> = {
    member: 'Miembros',
    parameter: 'Parámetros',
    parameterType: 'Tipos de parámetro',
    area: 'Áreas',
    auditLog: 'Auditoría',
    organizationSettings: 'Ajustes de la empresa',
    role: 'Roles',
    zone: 'Zonas',
    disposalSite: 'Sitios de disposición',
    wasteType: 'Residuos',
    axleConfiguration: 'Configuración de ejes',
    scale: 'Básculas',
    client: 'Clientes',
    siesa: 'Siesa',
    wasteRequest: 'Solicitudes de recolección',
    deliveryProposal: 'Propuestas de entrega',
    workflow: 'Flujos de solicitudes',
    tariff: 'Tarifas',
    treatment: 'Tratamientos',
    vehicle: 'Vehículos',
    driver: 'Conductores',
    transportationCompany: 'Empresas de transporte',
    vehicleAssignment: 'Asignaciones de vehículos',
    fixedRoute: 'Rutas fijas',
    scheduledService: 'Servicios programados',
    weighing: 'Pesaje en báscula',
    form: 'Formularios',
    formSubmission: 'Respuestas de formularios',
    reports: 'Reportes',
    notification: 'Notificaciones',
    plantillas: 'Plantillas',
    documentos: 'Documentos emitidos',
    fragmentos: 'Fragmentos',
    bloques: 'Encabezados y pies',
    cargos: 'Cargos (firmas)',
    categorias: 'Categorías de plantillas',
};

export const ACTION_LABELS: Record<string, string> = {
    create: 'Crear',
    update: 'Actualizar',
    delete: 'Eliminar',
    toggleActive: 'Activar/desactivar',
    updateSequences: 'Actualizar consecutivos',
    updateTicket: 'Actualizar tiquete',
    updateDriverApp: 'Actualizar app del conductor',
    invitePortal: 'Dar acceso al portal',
    allowOverdueCartera: 'Permitir acciones con cartera vencida',
    creditStudy: 'Estudio de crédito',
    read: 'Ver',
    assignMember: 'Asignar miembros',
    assignWasteType: 'Asignar tipo de residuo',
    export: 'Exportar',
    validateClient: 'Validar cliente',
    manageNotificationSettings: 'Gestionar notificaciones',
    decideCartera: 'Decidir cartera pendiente',
    manageDocuments: 'Cargar documentos',
    negotiateTariff: 'Negociar tarifas',
    reopen: 'Reabrir cerradas',
    assign: 'Asignar',
    sync: 'Sincronizar',
    updateUser: 'Editar datos de la cuenta',
    setPassword: 'Restablecer contraseña',
    exclude: 'Excluir',
    reassignVehicle: 'Cambiar vehículo',
    updateStatus: 'Actualizar estado',
    updatePriority: 'Actualizar prioridad',
    recordResult: 'Registrar resultado',
    viewEvidence: 'Ver evidencias',
    registerEntry: 'Registrar ingreso',
    registerExit: 'Registrar salida',
    adjustAllocation: 'Ajustar reparto',
    publish: 'Publicar',
    manageFields: 'Gestionar campos',
    approve: 'Aprobar',
    manageAssets: 'Gestionar imágenes',
    generate: 'Generar',
    void: 'Anular',
    manageSeries: 'Gestionar series',
    associateTemplates: 'Asociar plantillas',
};

const GENERAL_MODULE = 'GENERAL' as const;
const MODULE_FILTER_ALL = 'all';
const GENERAL_MODULE_LABEL = 'General / Administración';

type ModuleKey = OrganizationModuleCode | typeof GENERAL_MODULE;

type PermissionEntry = {
    resource: string;
    action: string;
    module: ModuleKey;
    resourceLabel: string;
    actionLabel: string;
    search: string;
};

type ResourceGroup = {
    resource: string;
    label: string;
    actions: PermissionEntry[];
};

type ModuleGroup = {
    module: ModuleKey;
    label: string;
    resources: ResourceGroup[];
};

function normalizeText(value: string): string {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
}

function moduleLabel(module: ModuleKey): string {
    return module === GENERAL_MODULE ? GENERAL_MODULE_LABEL : ORGANIZATION_MODULE_LABELS[module];
}

function moduleOrderIndex(module: ModuleKey): number {
    return module === GENERAL_MODULE
        ? ORGANIZATION_MODULES.length
        : (ORGANIZATION_MODULES as readonly string[]).indexOf(module);
}

function emptyPermissions(): Record<string, string[]> {
    return Object.fromEntries(Object.keys(customStatement).map((resource) => [resource, [] as string[]]));
}

export function RoleForm({ onDone, role }: { onDone: () => void; role?: Role | null }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const { data: activeOrganization } = authClient.useActiveOrganization();
    const organizationId = activeOrganization?.id;
    const modulesQuery = useQuery({
        ...organizationModulesQueryOptions(organizationId),
        enabled: !!organizationId,
    });
    const enabledModules = useMemo(() => modulesQuery.data?.modules ?? [], [modulesQuery.data]);
    const isEdit = !!role;
    const isBuiltIn = isEdit && !role.isCustom;
    const [roleName, setRoleName] = useState(role?.name ?? '');
    const [permissions, setPermissions] = useState<Record<string, string[]>>(
        () => role?.permission ?? emptyPermissions(),
    );
    const [search, setSearch] = useState('');
    const [moduleFilter, setModuleFilter] = useState<string>(MODULE_FILTER_ALL);

    const entries = useMemo<PermissionEntry[]>(() => {
        const result: PermissionEntry[] = [];
        for (const [resource, actions] of Object.entries(customStatement)) {
            for (const action of actions as readonly string[]) {
                if (!isPermissionInEnabledModules(resource, action, enabledModules)) continue;
                const module = moduleForPermission(resource, action) ?? GENERAL_MODULE;
                const resourceLabel = RESOURCE_LABELS[resource] ?? resource;
                const actionLabel = ACTION_LABELS[action] ?? action;
                result.push({
                    resource,
                    action,
                    module,
                    resourceLabel,
                    actionLabel,
                    search: normalizeText(`${resourceLabel} ${actionLabel}`),
                });
            }
        }
        return result;
    }, [enabledModules]);

    const moduleGroups = useMemo<ModuleGroup[]>(() => {
        const byModule = new Map<ModuleKey, Map<string, ResourceGroup>>();
        for (const entry of entries) {
            const resources = byModule.get(entry.module) ?? new Map<string, ResourceGroup>();
            const resourceGroup = resources.get(entry.resource) ?? {
                resource: entry.resource,
                label: entry.resourceLabel,
                actions: [],
            };
            resourceGroup.actions.push(entry);
            resources.set(entry.resource, resourceGroup);
            byModule.set(entry.module, resources);
        }
        return [...byModule.entries()]
            .map(([module, resources]) => ({
                module,
                label: moduleLabel(module),
                resources: [...resources.values()],
            }))
            .sort((a, b) => moduleOrderIndex(a.module) - moduleOrderIndex(b.module));
    }, [entries]);

    const normalizedSearch = normalizeText(search.trim());
    const filteredGroups = useMemo<ModuleGroup[]>(() => {
        return moduleGroups
            .filter((group) => moduleFilter === MODULE_FILTER_ALL || group.module === moduleFilter)
            .map((group) => ({
                ...group,
                resources: group.resources
                    .map((resourceGroup) => ({
                        ...resourceGroup,
                        actions: resourceGroup.actions.filter(
                            (entry) => !normalizedSearch || entry.search.includes(normalizedSearch),
                        ),
                    }))
                    .filter((resourceGroup) => resourceGroup.actions.length > 0),
            }))
            .filter((group) => group.resources.length > 0);
    }, [moduleGroups, moduleFilter, normalizedSearch]);

    const selectedCount = useMemo(
        () => Object.values(permissions).reduce((sum, actions) => sum + actions.length, 0),
        [permissions],
    );

    const hiddenAssignedCount = useMemo(() => {
        let count = 0;
        for (const [resource, actions] of Object.entries(permissions)) {
            const allowedActions = customStatement[resource as keyof typeof customStatement] as readonly string[] | undefined;
            if (!allowedActions) continue;
            for (const action of actions) {
                if (!allowedActions.includes(action)) continue;
                if (!isPermissionInEnabledModules(resource, action, enabledModules)) count += 1;
            }
        }
        return count;
    }, [permissions, enabledModules]);

    const visibleCount = filteredGroups.reduce(
        (sum, group) => sum + group.resources.reduce((resourceSum, resourceGroup) => resourceSum + resourceGroup.actions.length, 0),
        0,
    );

    function togglePermission(resource: string, action: string, checked: boolean) {
        setPermissions((prev) => {
            const current = new Set(prev[resource] ?? []);
            if (checked) current.add(action);
            else current.delete(action);
            return { ...prev, [resource]: [...current] };
        });
    }

    function isSelected(resource: string, action: string): boolean {
        return permissions[resource]?.includes(action) ?? false;
    }

    function countSelected(resources: readonly ResourceGroup[]): number {
        return resources.reduce(
            (sum, resourceGroup) => sum + resourceGroup.actions.filter((entry) => isSelected(entry.resource, entry.action)).length,
            0,
        );
    }

    function countActions(resources: readonly ResourceGroup[]): number {
        return resources.reduce((sum, resourceGroup) => sum + resourceGroup.actions.length, 0);
    }

    function clearFilters() {
        setSearch('');
        setModuleFilter(MODULE_FILTER_ALL);
    }

    const saveRole = useMutation({
        mutationFn: async () => {
            const permission = Object.fromEntries(
                Object.entries(permissions).filter(([, actions]) => actions.length > 0),
            );
            if (isBuiltIn) {
                await apiClient.patch(`/api/roles/built-in/${role!.name}`, { permission });
            } else if (isEdit) {
                await apiClient.patch(`/api/roles/${role!.id}`, {
                    ...(roleName !== role!.name ? { roleName } : {}),
                    permission,
                });
            } else {
                await apiClient.post('/api/roles', { role: roleName, permission });
            }
        },
        onSuccess: async () => {
            toast.success(isEdit ? 'Rol actualizado.' : 'Rol creado.');
            await queryClient.invalidateQueries({ queryKey: ['roles'] });
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        saveRole.mutate();
    }

    const saveError = saveRole.error as { message?: string } | null;
    const isFiltering = normalizedSearch.length > 0 || moduleFilter !== MODULE_FILTER_ALL;
    const modulesLoading = modulesQuery.isPending && !modulesQuery.data;

    return (
        <div className="flex max-h-[85svh] min-h-0 flex-1 flex-col overflow-hidden sm:max-h-[85vh]">
            <DialogHeader className="shrink-0 space-y-1 border-b border-border px-6 py-4 pr-12">
                <DialogTitle>{isEdit ? 'Editar rol' : 'Crear rol'}</DialogTitle>
                <DialogDescription>Define el nombre del rol y activa los permisos por módulo.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                <div className="flex shrink-0 flex-col gap-4 border-b border-border px-6 py-4">
                    {saveError && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {saveError.message ?? (isEdit ? 'No se pudo actualizar el rol.' : 'No se pudo crear el rol.')}
                            </AlertDescription>
                        </Alert>
                    )}
                    <div className="grid max-w-sm gap-1.5">
                        <Label htmlFor="role-name">Nombre</Label>
                        <Input
                            id="role-name"
                            required
                            autoFocus={!isEdit}
                            disabled={isBuiltIn}
                            value={roleName}
                            onChange={(e) => setRoleName(e.target.value)}
                        />
                    </div>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                        <div className="grid flex-1 gap-1.5">
                            <Label htmlFor="permission-search" className="text-xs text-muted-foreground">
                                Buscar permiso
                            </Label>
                            <div className="relative">
                                <Search
                                    aria-hidden
                                    className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                                />
                                <Input
                                    id="permission-search"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') e.preventDefault();
                                    }}
                                    placeholder="Ej. exportar, cliente, validar cartera"
                                    autoComplete="off"
                                    className="pr-9 pl-8"
                                />
                                {search && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-sm"
                                        aria-label="Limpiar búsqueda"
                                        className="absolute top-1/2 right-1 size-7 -translate-y-1/2"
                                        onClick={() => setSearch('')}
                                    >
                                        <X />
                                    </Button>
                                )}
                            </div>
                        </div>
                        <div className="grid gap-1.5 sm:w-56">
                            <Label htmlFor="permission-module" className="text-xs text-muted-foreground">
                                Módulo
                            </Label>
                            <Select value={moduleFilter} onValueChange={setModuleFilter}>
                                <SelectTrigger id="permission-module" className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={MODULE_FILTER_ALL}>Todos los módulos</SelectItem>
                                    {moduleGroups.map((group) => (
                                        <SelectItem key={group.module} value={group.module}>
                                            {group.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span>
                            Mostrando {visibleCount} de {entries.length} permisos · {selectedCount} activos
                        </span>
                        {modulesQuery.isSuccess && hiddenAssignedCount > 0 && (
                            <span>
                                Se conservan {hiddenAssignedCount}{' '}
                                {hiddenAssignedCount === 1 ? 'permiso' : 'permisos'} de módulos no activos.
                            </span>
                        )}
                    </div>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
                    {modulesLoading ? (
                        <div className="grid gap-3 md:grid-cols-2">
                            {Array.from({ length: 4 }).map((_, index) => (
                                <div key={index} className="flex flex-col gap-3 rounded-lg border border-border p-3">
                                    <Skeleton className="h-4 w-32" />
                                    <Skeleton className="h-4 w-full" />
                                    <Skeleton className="h-4 w-3/4" />
                                </div>
                            ))}
                        </div>
                    ) : filteredGroups.length === 0 ? (
                        <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border px-4 py-10 text-center">
                            <p className="text-sm font-medium text-foreground">Sin permisos para mostrar</p>
                            <p className="text-xs text-muted-foreground">
                                Prueba con otro término de búsqueda o selecciona otro módulo.
                            </p>
                            {isFiltering && (
                                <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
                                    Limpiar filtros
                                </Button>
                            )}
                        </div>
                    ) : (
                        <div className="flex flex-col gap-5">
                            {filteredGroups.map((group) => (
                                <section key={group.module} aria-label={group.label} className="flex flex-col gap-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <h2 className="text-sm font-semibold text-foreground">{group.label}</h2>
                                        <span className="text-xs text-muted-foreground">
                                            {countSelected(group.resources)}/{countActions(group.resources)} activos
                                        </span>
                                    </div>
                                    <div className="grid gap-3 md:grid-cols-2">
                                        {group.resources.map((resourceGroup) => (
                                            <div
                                                key={resourceGroup.resource}
                                                className="rounded-lg border border-border p-3"
                                            >
                                                <div className="mb-2 flex items-center justify-between gap-2">
                                                    <h3 className="text-sm font-medium text-foreground">
                                                        {resourceGroup.label}
                                                    </h3>
                                                    <span className="text-xs text-muted-foreground">
                                                        {countSelected([resourceGroup])}/{resourceGroup.actions.length}
                                                    </span>
                                                </div>
                                                <div className="flex flex-col gap-2.5">
                                                    {resourceGroup.actions.map((entry) => {
                                                        const inputId = `perm-${entry.resource}-${entry.action}`;
                                                        return (
                                                            <div
                                                                key={entry.action}
                                                                className="flex items-center justify-between gap-3"
                                                            >
                                                                <Label
                                                                    htmlFor={inputId}
                                                                    className="cursor-pointer text-sm font-normal leading-tight text-foreground"
                                                                >
                                                                    {entry.actionLabel}
                                                                </Label>
                                                                <Switch
                                                                    id={inputId}
                                                                    checked={isSelected(entry.resource, entry.action)}
                                                                    disabled={saveRole.isPending}
                                                                    onCheckedChange={(checked) =>
                                                                        togglePermission(
                                                                            entry.resource,
                                                                            entry.action,
                                                                            checked,
                                                                        )
                                                                    }
                                                                />
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            ))}
                        </div>
                    )}
                </div>
                <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-border px-6 py-3 sm:flex-row sm:items-center sm:justify-end">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={saveRole.isPending || !roleName.trim() || !isOnline}>
                        {saveRole.isPending ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Crear rol'}
                    </Button>
                </div>
            </form>
        </div>
    );
}
