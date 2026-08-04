import { useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Role } from '@repo/shared';
import { AlertCircle, Check, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { authClient } from '../lib/auth-client';
import { requirePermission } from '../lib/route-guards';
import { rolesQueryKey, rolesQueryOptions, usePermissions } from '../lib/permissions';
import { AppLayout } from '../components/AppLayout';
import { RoleForm, RESOURCE_LABELS, ACTION_LABELS } from '../components/forms/RoleForm';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../components/ui/table';
import { MotionTableBody, MotionTableRow } from '../components/motion-table';
import { rowFade, rowStagger } from '../lib/motion';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/tabs';
import { Dialog, DialogContent } from '../components/ui/dialog';

export const Route = createFileRoute('/roles')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'ac', 'read');
    },
    component: RolesPage,
});

function PermissionBadges({ permission }: { permission: Record<string, string[]> | null }) {
    const entries = Object.entries(permission ?? {}).filter(([, actions]) => actions.length > 0);
    if (entries.length === 0) return <span className="text-muted-foreground">—</span>;
    return (
        <div className="flex flex-wrap gap-1">
            {entries.map(([resource, actions]) => (
                <Badge key={resource} variant="outline" className="font-mono text-[11px] font-normal">
                    {RESOURCE_LABELS[resource] ?? resource}: {actions.map((action) => ACTION_LABELS[action] ?? action).join(', ')}
                </Badge>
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

function RolesPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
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

    const [showForm, setShowForm] = useState(false);
    const permissionMatrix = useMemo(() => buildPermissionMatrix(roles), [roles]);
    const matrixRoles = roles ?? [];

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Roles' }]}>
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-semibold text-foreground">Roles</h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Editar o borrar roles existentes.
                    </p>
                </div>
                {can('ac', 'create') && (
                    <Button onClick={() => setShowForm(true)}>
                        <Plus />
                        Crear rol
                    </Button>
                )}
            </div>

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
                    <RoleForm onDone={() => setShowForm(false)} />
                </DialogContent>
            </Dialog>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar los roles.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <div className="flex flex-col gap-2">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                </div>
            )}

            {!isPending && !error && (
                <Tabs defaultValue="roles">
                    <TabsList variant={"line"}>
                        <TabsTrigger value="roles">Roles</TabsTrigger>
                        <TabsTrigger value="permissions">Permisos</TabsTrigger>
                    </TabsList>

                    <TabsContent value="roles">
                        {!roles || roles.length === 0 ? (
                            <p className="py-8 text-center text-sm text-muted-foreground">No hay roles.</p>
                        ) : (
                            <div className="max-h-[60vh] overflow-y-auto rounded-lg border border-border">
                                <Table>
                                    <TableHeader className="sticky top-0 z-10 bg-card">
                                        <TableRow>
                                            <TableHead>Nombre</TableHead>
                                            <TableHead>Tipo</TableHead>
                                            <TableHead>Estado</TableHead>
                                            <TableHead>Permisos</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                        {roles.map((role) => (
                                            <MotionTableRow variants={rowFade} key={role.id ?? role.name}>
                                                <TableCell className="whitespace-nowrap">{role.name}</TableCell>
                                                <TableCell className="whitespace-nowrap">
                                                    <Badge variant={role.isCustom ? 'secondary' : 'default'}>
                                                        {role.isCustom ? 'Custom' : 'Built-in'}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="whitespace-nowrap">
                                                    {role.isCustom && can('role', 'toggleActive') ? (
                                                        <Badge variant={role.active ? 'default' : 'outline'} asChild>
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
                                                        <Badge variant={role.active ? 'default' : 'outline'}>
                                                            {role.active ? 'Activo' : 'Inactivo'}
                                                        </Badge>
                                                    )}
                                                </TableCell>
                                                <TableCell className="min-w-64 whitespace-normal">
                                                    <PermissionBadges permission={role.permission} />
                                                </TableCell>
                                            </MotionTableRow>
                                        ))}
                                    </MotionTableBody>
                                </Table>
                            </div>
                        )}
                    </TabsContent>

                    <TabsContent value="permissions">
                        {permissionMatrix.length === 0 ? (
                            <p className="py-8 text-center text-sm text-muted-foreground">
                                Ningún rol tiene permisos asignados todavía.
                            </p>
                        ) : (
                            <div className="max-h-[60vh] overflow-auto rounded-lg border border-border">
                                <Table>
                                    <TableHeader className="sticky top-0 z-20 bg-card">
                                        <TableRow>
                                            <TableHead className="sticky left-0 z-10 bg-card">Recurso</TableHead>
                                            <TableHead>Acción</TableHead>
                                            {matrixRoles.map((role) => (
                                                <TableHead key={role.id ?? role.name} className="text-center">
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
                            </div>
                        )}
                    </TabsContent>
                </Tabs>
            )}
        </AppLayout>
    );
}
