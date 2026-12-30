import { FLAT_BADGE_CLASS, statusBadgeClass } from '@/lib/tone-colors';
import { EmptyState } from '@/components/empty-state';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Role } from '@repo/shared';
import { AlertCircle, Check, ChevronRight, Info, KeyRound, LockKeyhole, Minus, Pencil, Plus, ShieldCheck, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { authClient } from '../../../../lib/auth-client';
import { rolesQueryKey, rolesQueryOptions, usePermissions } from '../../../../lib/permissions';
import { AppLayout } from '../../../../components/AppLayout';
import { SearchInput } from '../../../../components/search-input';
import { RoleForm, RESOURCE_LABELS, ACTION_LABELS } from '../components/RoleForm';
import { Button } from '../../../../components/ui/button';
import { Badge } from '../../../../components/ui/badge';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../../../../components/ui/table';
import { MotionTableBody, MotionTableRow } from '../../../../components/motion-table';
import { DesktopOnly, RecordCard, RecordCardList } from '../../../../components/record-card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { rowFade, rowStagger } from '../../../../lib/motion';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../../../../components/ui/tabs';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '../../../../components/ui/sheet';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../../../components/ui/tooltip';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { RowActions } from '../../../../components/row-actions';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

function permissionEntries(permission: Record<string, string[]> | null) {
    return Object.entries(permission ?? {}).filter(([, actions]) => actions.length > 0);
}

function countPermissions(permission: Record<string, string[]> | null): number {
    return permissionEntries(permission).reduce((sum, [, actions]) => sum + actions.length, 0);
}

function RoleTypeBadge({ isCustom }: { isCustom: boolean }) {
    return (
        <Badge
            variant="outline"
            className={`gap-1 border-transparent font-medium ${
                isCustom ? FLAT_BADGE_CLASS.violet : FLAT_BADGE_CLASS.neutral
            }`}
        >
            {isCustom ? (
                <Sparkles className="size-3" aria-hidden="true" />
            ) : (
                <LockKeyhole className="size-3" aria-hidden="true" />
            )}
            {isCustom ? 'Personalizado' : 'Del sistema'}
        </Badge>
    );
}

function RolePermissionsList({ permission }: { permission: Record<string, string[]> | null }) {
    const entries = permissionEntries(permission);
    if (entries.length === 0) {
        return <p className="text-sm text-muted-foreground">Este rol no tiene permisos asignados.</p>;
    }
    return (
        <div className="flex flex-col gap-3">
            {entries.map(([resource, actions]) => (
                <div key={resource} className="flex flex-col gap-1.5 rounded-lg border border-border p-3">
                    <span className="text-sm font-medium text-foreground">
                        {RESOURCE_LABELS[resource] ?? resource}
                    </span>
                    <div className="flex flex-wrap gap-1">
                        {actions.map((action) => (
                            <Badge key={action} variant="outline" className="font-mono text-[11px] font-normal">
                                {ACTION_LABELS[action] ?? action}
                            </Badge>
                        ))}
                    </div>
                </div>
            ))}
        </div>
    );
}

type PermissionMatrixRow = {
    resource: string;
    action: string;
};

type PermissionGroup = {
    resource: string;
    label: string;
    rows: PermissionMatrixRow[];
};

function buildPermissionMatrix(roles: Role[] | undefined): PermissionMatrixRow[] {
    const byResource = new Map<string, Set<string>>();
    for (const role of roles ?? []) {
        for (const [resource, actions] of Object.entries(role.permission ?? {})) {
            if (!byResource.has(resource)) byResource.set(resource, new Set());
            for (const action of actions) byResource.get(resource)!.add(action);
        }
    }
    const rows: PermissionMatrixRow[] = [];
    for (const [resource, actions] of byResource) {
        for (const action of actions) rows.push({ resource, action });
    }
    return rows.sort((a, b) => a.resource.localeCompare(b.resource) || a.action.localeCompare(b.action));
}

export function RolesPage() {
    const queryClient = useQueryClient();
    const { can, isSuperAdmin } = usePermissions();
    const isOnline = useOnlineStatus();
    const { data: activeOrganization } = authClient.useActiveOrganization();
    const organizationId = activeOrganization?.id;
    const {
        data: roles,
        isPending,
        error,
    } = useQuery(rolesQueryOptions(organizationId));

    const toggleActive = useMutation({
        mutationFn: ({ id, active }: { id: string; active: boolean }) =>
            apiClient.patch<Role>(`/api/roles/${id}/active`, { active }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: rolesQueryKey(organizationId) });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    function canEditRole(role: Role) {
        if (role.isCustom) return can('ac', 'update');
        if (role.name === 'admin') return isSuperAdmin;
        return can('ac', 'update');
    }

    const [showForm, setShowForm] = useState(false);
    const [editTarget, setEditTarget] = useState<Role | null>(null);
    const [detailTarget, setDetailTarget] = useState<Role | null>(null);
    const [permissionSearch, setPermissionSearch] = useState('');
    const [collapsedResources, setCollapsedResources] = useState<Set<string>>(new Set());
    const orderedRoles = useMemo(
        () =>
            [...(roles ?? [])].sort((a, b) => {
                if (a.isCustom !== b.isCustom) return a.isCustom ? 1 : -1;
                return a.name.localeCompare(b.name);
            }),
        [roles],
    );
    const permissionMatrix = useMemo(() => buildPermissionMatrix(orderedRoles), [orderedRoles]);
    const matrixRoles = orderedRoles;
    const permissionGroups = useMemo<PermissionGroup[]>(() => {
        const query = permissionSearch.trim().toLowerCase();
        const groups: PermissionGroup[] = [];
        for (const row of permissionMatrix) {
            const label = RESOURCE_LABELS[row.resource] ?? row.resource;
            const actionLabel = ACTION_LABELS[row.action] ?? row.action;
            if (
                query &&
                ![row.resource, label, row.action, actionLabel].some((value) =>
                    value.toLowerCase().includes(query),
                )
            ) {
                continue;
            }
            const last = groups[groups.length - 1];
            if (last && last.resource === row.resource) {
                last.rows.push(row);
            } else {
                groups.push({ resource: row.resource, label, rows: [row] });
            }
        }
        return groups;
    }, [permissionMatrix, permissionSearch]);
    const filteredPermissionCount = permissionGroups.reduce((sum, group) => sum + group.rows.length, 0);
    const hasPermissionQuery = permissionSearch.trim().length > 0;
    const permissionGridStyle = {
        gridTemplateColumns: `minmax(0, 1fr) repeat(${matrixRoles.length}, minmax(84px, 104px))`,
    };
    const allResourcesExpanded = permissionGroups.every((group) => !collapsedResources.has(group.resource));
    function toggleResource(resource: string) {
        setCollapsedResources((prev) => {
            const next = new Set(prev);
            if (next.has(resource)) next.delete(resource);
            else next.add(resource);
            return next;
        });
    }
    function toggleAllResources() {
        if (allResourcesExpanded) {
            setCollapsedResources(new Set(permissionGroups.map((group) => group.resource)));
        } else {
            setCollapsedResources(new Set());
        }
    }
    const [mobileMatrixRole, setMobileMatrixRole] = useState('');
    const activeMatrixRole = matrixRoles.find((role) => role.name === mobileMatrixRole) ?? matrixRoles[0];

    const renderRoleStatus = (role: Role) =>
        role.isCustom && can('role', 'toggleActive') ? (
            <Badge variant="outline" className={statusBadgeClass(role.active)} asChild>
                <button
                    type="button"
                    disabled={toggleActive.isPending}
                    onClick={() =>
                        toggleActive.mutate({
                            id: role.id!,
                            active: !role.active,
                        })
                    }
                >
                    {role.active ? 'Activo' : 'Inactivo'}
                </button>
            </Badge>
        ) : (
            <Badge variant="outline" className={statusBadgeClass(role.active)}>{role.active ? 'Activo' : 'Inactivo'}</Badge>
        );

    const renderRolePermissionsButton = (role: Role) => (
        <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 px-2.5 text-xs"
            onClick={() => setDetailTarget(role)}
        >
            <ShieldCheck className="size-3.5 text-muted-foreground" />
            {countPermissions(role.permission)} permisos
        </Button>
    );

    const renderRoleActions = (role: Role) => {
        if (!can('ac', 'update')) return null;
        if (!canEditRole(role)) {
            return (
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-7 cursor-not-allowed text-muted-foreground"
                        >
                            <Info className="size-3.5" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                        Solo un superadministrador puede editar los permisos del rol Administrador.
                    </TooltipContent>
                </Tooltip>
            );
        }
        return (
            <RowActions
                label="Acciones del rol"
                items={[
                    {
                        label: 'Editar permisos',
                        icon: Pencil,
                        onSelect: () => setEditTarget(role),
                    },
                ]}
            />
        );
    };

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Roles' }]}>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold text-foreground">Roles</h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Editar o borrar roles existentes.
                    </p>
                </div>
                {can('ac', 'create') && (
                    <Button disabled={!isOnline} onClick={() => setShowForm(true)}>
                        <Plus />
                        Crear rol
                    </Button>
                )}
            </div>

            <ResponsiveDialog open={showForm} onOpenChange={setShowForm}>
                <ResponsiveDialogContent size="wide" fixedChrome className="sm:max-w-4xl">
                    <RoleForm onDone={() => setShowForm(false)} />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!editTarget} onOpenChange={(open) => !open && setEditTarget(null)}>
                <ResponsiveDialogContent size="wide" fixedChrome className="sm:max-w-4xl">
                    {editTarget && <RoleForm role={editTarget} onDone={() => setEditTarget(null)} />}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <Sheet open={!!detailTarget} onOpenChange={(open) => !open && setDetailTarget(null)}>
                <SheetContent className="w-full overflow-y-auto sm:max-w-md">
                    {detailTarget && (
                        <>
                            <SheetHeader>
                                <SheetTitle>{detailTarget.name}</SheetTitle>
                                <SheetDescription className="flex flex-wrap items-center gap-2">
                                    <RoleTypeBadge isCustom={detailTarget.isCustom} />
                                    <Badge variant="outline" className={statusBadgeClass(detailTarget.active)}>
                                        {detailTarget.active ? 'Activo' : 'Inactivo'}
                                    </Badge>
                                </SheetDescription>
                            </SheetHeader>
                            <div className="flex flex-col gap-3 px-4 pb-6">
                                <RolePermissionsList permission={detailTarget.permission} />
                            </div>
                        </>
                    )}
                </SheetContent>
            </Sheet>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar los roles.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-2">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                    </div>
                </OfflineOrSkeleton>
            )}

            {!isPending && !error && (
                <Tabs defaultValue="roles">
                    <TabsList variant={"line"}>
                        <TabsTrigger value="roles">
                            <ShieldCheck className="size-3.5" aria-hidden="true" />
                            Roles
                        </TabsTrigger>
                        <TabsTrigger value="permissions">
                            <KeyRound className="size-3.5" aria-hidden="true" />
                            Permisos
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="roles">
                        {!roles || roles.length === 0 ? (
                            <EmptyState
                                title="No hay roles"
                                description="Crea un rol personalizado para asignar permisos."
                            />
                        ) : (
                            <>
                                <RecordCardList>
                                    {orderedRoles.map((role) => (
                                        <RecordCard
                                            key={role.id ?? role.name}
                                            title={role.name}
                                            badge={<RoleTypeBadge isCustom={role.isCustom} />}
                                            fields={[
                                                { label: 'Estado', value: renderRoleStatus(role) },
                                                { label: 'Permisos', value: renderRolePermissionsButton(role) },
                                            ]}
                                            actions={renderRoleActions(role) || undefined}
                                        />
                                    ))}
                                </RecordCardList>
                                <DesktopOnly className="rounded-lg border border-border">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Acciones</TableHead>
                                                <TableHead>Nombre</TableHead>
                                                <TableHead>Tipo</TableHead>
                                                <TableHead>Estado</TableHead>
                                                <TableHead>Permisos</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                            {orderedRoles.map((role) => (
                                                <MotionTableRow variants={rowFade} key={role.id ?? role.name}>
                                                    <TableCell>{renderRoleActions(role)}</TableCell>
                                                    <TableCell className="whitespace-nowrap">{role.name}</TableCell>
                                                    <TableCell className="whitespace-nowrap">
                                                        <RoleTypeBadge isCustom={role.isCustom} />
                                                    </TableCell>
                                                    <TableCell className="whitespace-nowrap">{renderRoleStatus(role)}</TableCell>
                                                    <TableCell className="whitespace-nowrap">
                                                        {renderRolePermissionsButton(role)}
                                                    </TableCell>
                                                </MotionTableRow>
                                            ))}
                                        </MotionTableBody>
                                    </Table>
                                </DesktopOnly>
                            </>
                        )}
                    </TabsContent>

                    <TabsContent value="permissions" className="flex flex-col gap-4 pt-2">
                        {permissionMatrix.length === 0 ? (
                            <EmptyState
                                title="Sin permisos asignados"
                                description="Ningún rol tiene permisos asignados todavía."
                            />
                        ) : (
                            <>
                                <div className="flex flex-col gap-3 md:hidden">
                                    <Select value={activeMatrixRole?.name ?? ''} onValueChange={setMobileMatrixRole}>
                                        <SelectTrigger className="w-full" aria-label="Rol">
                                            <SelectValue placeholder="Selecciona un rol" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {matrixRoles.map((role) => (
                                                <SelectItem key={role.id ?? role.name} value={role.name}>
                                                    {role.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    {activeMatrixRole && <RolePermissionsList permission={activeMatrixRole.permission} />}
                                </div>
                                <div className="hidden flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2 md:flex">
                                    <SearchInput
                                        value={permissionSearch}
                                        onValueChange={setPermissionSearch}
                                        placeholder="Buscar recurso o acción"
                                        aria-label="Buscar permiso"
                                        maxLength={100}
                                        autoComplete="off"
                                    />
                                    <div className="flex items-center gap-3">
                                        <span className="text-xs tabular-nums text-muted-foreground">
                                            {filteredPermissionCount} de {permissionMatrix.length} permisos
                                        </span>
                                        {!hasPermissionQuery && (
                                            <Button variant="outline" size="sm" onClick={toggleAllResources}>
                                                {allResourcesExpanded ? 'Contraer todo' : 'Expandir todo'}
                                            </Button>
                                        )}
                                    </div>
                                </div>
                                {permissionGroups.length === 0 ? (
                                    <div className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
                                        No hay permisos que coincidan con la búsqueda.
                                    </div>
                                ) : (
                                    <DesktopOnly className="max-h-[68vh] overflow-auto rounded-xl border border-border bg-muted/20 p-3">
                                        <div className="flex flex-col gap-3">
                                            {permissionGroups.map((group) => {
                                                const open =
                                                    hasPermissionQuery || !collapsedResources.has(group.resource);
                                                return (
                                                    <section
                                                        key={group.resource}
                                                        className="overflow-hidden rounded-lg border border-border bg-card"
                                                    >
                                                        <button
                                                            type="button"
                                                            aria-expanded={open}
                                                            onClick={() => toggleResource(group.resource)}
                                                            className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:outline-none"
                                                        >
                                                            <span className="flex min-w-0 items-center gap-2">
                                                                <ChevronRight
                                                                    className={`size-4 shrink-0 text-muted-foreground transition-transform ${
                                                                        open ? 'rotate-90' : ''
                                                                    }`}
                                                                    aria-hidden="true"
                                                                />
                                                                <span className="truncate text-sm font-semibold text-foreground">
                                                                    {group.label}
                                                                </span>
                                                                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-muted-foreground">
                                                                    {group.rows.length}
                                                                </span>
                                                            </span>
                                                            <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
                                                                {group.rows.length}{' '}
                                                                {group.rows.length === 1 ? 'acción' : 'acciones'}
                                                            </span>
                                                        </button>
                                                        {open && (
                                                            <div className="border-t border-border">
                                                                <div
                                                                    className="grid items-center border-b border-border bg-muted/20"
                                                                    style={permissionGridStyle}
                                                                >
                                                                    <span className="px-4 py-2 text-xs font-medium text-muted-foreground">
                                                                        Acción
                                                                    </span>
                                                                    {matrixRoles.map((role) => (
                                                                        <span
                                                                            key={role.id ?? role.name}
                                                                            className="px-2 py-1.5 text-center text-xs font-semibold text-foreground"
                                                                        >
                                                                            {role.name}
                                                                        </span>
                                                                    ))}
                                                                </div>
                                                                {group.rows.map((row) => (
                                                                    <div
                                                                        key={`${row.resource}-${row.action}`}
                                                                        className="grid items-center border-b border-border/60 last:border-b-0 hover:bg-muted/30"
                                                                        style={permissionGridStyle}
                                                                    >
                                                                        <span className="px-4 py-2.5 text-sm font-medium text-foreground">
                                                                            {ACTION_LABELS[row.action] ?? row.action}
                                                                        </span>
                                                                        {matrixRoles.map((role) => {
                                                                            const granted = role.permission?.[
                                                                                row.resource
                                                                            ]?.includes(row.action);
                                                                            return (
                                                                                <span
                                                                                    key={role.id ?? role.name}
                                                                                    className="flex justify-center px-2 py-2.5"
                                                                                >
                                                                                    {granted ? (
                                                                                        <span
                                                                                            className="inline-flex size-6 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600 dark:bg-emerald-400/15 dark:text-emerald-300"
                                                                                            title="Permitido"
                                                                                        >
                                                                                            <Check
                                                                                                className="size-3.5"
                                                                                                strokeWidth={2.5}
                                                                                                aria-hidden="true"
                                                                                            />
                                                                                            <span className="sr-only">
                                                                                                Permitido
                                                                                            </span>
                                                                                        </span>
                                                                                    ) : (
                                                                                        <span
                                                                                            className="inline-flex size-6 items-center justify-center text-muted-foreground/35"
                                                                                            title="Sin permiso"
                                                                                        >
                                                                                            <Minus
                                                                                                className="size-3.5"
                                                                                                aria-hidden="true"
                                                                                            />
                                                                                            <span className="sr-only">
                                                                                                Sin permiso
                                                                                            </span>
                                                                                        </span>
                                                                                    )}
                                                                                </span>
                                                                            );
                                                                        })}
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </section>
                                                );
                                            })}
                                        </div>
                                    </DesktopOnly>
                                )}
                            </>
                        )}
                    </TabsContent>
                </Tabs>
            )}
        </AppLayout>
    );
}
