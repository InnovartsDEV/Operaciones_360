import { statusBadgeClass } from '@/lib/tone-colors';
import { EmptyState } from '@/components/empty-state';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Role } from '@repo/shared';
import { AlertCircle, Check, Info, Pencil, Plus, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { authClient } from '../../../../lib/auth-client';
import { rolesQueryKey, rolesQueryOptions, usePermissions } from '../../../../lib/permissions';
import { AppLayout } from '../../../../components/AppLayout';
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
    const permissionMatrix = useMemo(() => buildPermissionMatrix(roles), [roles]);
    const matrixRoles = roles ?? [];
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
                                    <Badge variant={detailTarget.isCustom ? 'secondary' : 'default'}>
                                        {detailTarget.isCustom ? 'Custom' : 'Built-in'}
                                    </Badge>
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
                        <TabsTrigger value="roles">Roles</TabsTrigger>
                        <TabsTrigger value="permissions">Permisos</TabsTrigger>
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
                                    {roles.map((role) => (
                                        <RecordCard
                                            key={role.id ?? role.name}
                                            title={role.name}
                                            badge={
                                                <Badge variant={role.isCustom ? 'secondary' : 'default'}>
                                                    {role.isCustom ? 'Custom' : 'Built-in'}
                                                </Badge>
                                            }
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
                                            {roles.map((role) => (
                                                <MotionTableRow variants={rowFade} key={role.id ?? role.name}>
                                                    <TableCell>{renderRoleActions(role)}</TableCell>
                                                    <TableCell className="whitespace-nowrap">{role.name}</TableCell>
                                                    <TableCell className="whitespace-nowrap">
                                                        <Badge variant={role.isCustom ? 'secondary' : 'default'}>
                                                            {role.isCustom ? 'Custom' : 'Built-in'}
                                                        </Badge>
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

                    <TabsContent value="permissions">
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
                            <DesktopOnly className="max-h-[60vh] overflow-auto rounded-lg border border-border">
                                <Table>
                                    <TableHeader className="sticky top-0 z-20 bg-card">
                                        <TableRow>
                                            <TableHead className="sticky left-0 top-0 z-20 bg-card">Recurso</TableHead>
                                            <TableHead className="top-0 z-20 bg-card">Acción</TableHead>
                                            {matrixRoles.map((role) => (
                                                <TableHead
                                                    key={role.id ?? role.name}
                                                    className="top-0 z-20 bg-card text-center"
                                                >
                                                    {role.name}
                                                </TableHead>
                                            ))}
                                        </TableRow>
                                    </TableHeader>
                                    <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                        {permissionMatrix.map((row) => (
                                            <MotionTableRow variants={rowFade} key={`${row.resource}-${row.action}`}>
                                                <TableCell className="sticky left-0 z-10 bg-card">
                                                    {RESOURCE_LABELS[row.resource] ?? row.resource}
                                                </TableCell>
                                                <TableCell className="text-muted-foreground">
                                                    {ACTION_LABELS[row.action] ?? row.action}
                                                </TableCell>
                                                {matrixRoles.map((role) => {
                                                    const granted = role.permission?.[row.resource]?.includes(
                                                        row.action,
                                                    );
                                                    return (
                                                        <TableCell key={role.id ?? role.name} className="text-center">
                                                            {granted ? (
                                                                <Check className="mx-auto size-4 text-primary" />
                                                            ) : (
                                                                <span className="text-muted-foreground">—</span>
                                                            )}
                                                        </TableCell>
                                                    );
                                                })}
                                            </MotionTableRow>
                                        ))}
                                    </MotionTableBody>
                                </Table>
                            </DesktopOnly>
                            </>
                        )}
                    </TabsContent>
                </Tabs>
            )}
        </AppLayout>
    );
}
