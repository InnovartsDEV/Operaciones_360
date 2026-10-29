import { useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Area, Member } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { authClient } from '../lib/auth-client';
import { AppLayout } from '../components/AppLayout';
import { AreaForm, areasQueryKey } from '../components/forms/AreaForm';
import { OrgChart } from '../components/OrgChart';
import { StatStrip } from '../components/StatStrip';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { MotionTableBody, MotionTableRow } from '../components/motion-table';
import { DesktopOnly, RecordCard, RecordCardList } from '../components/record-card';
import { rowFade, rowStagger } from '../lib/motion';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '../components/ui/alert-dialog';
import { OfflineOrSkeleton } from '../components/pwa/OfflineOrSkeleton';
import { RowActions } from '../components/row-actions';
import { useOnlineStatus } from '../hooks/use-online-status';

export const Route = createFileRoute('/areas')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'area');
    },
    component: AreasPage,
});

function AreasPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const isOnline = useOnlineStatus();
    const membersQueryKey = ['members'] as const;
    const {
        data: areas,
        isPending,
        error: listError,
    } = useQuery({
        queryKey: areasQueryKey,
        queryFn: () => apiClient.get<Area[]>('/api/areas'),
    });

    const {
        data: members,
        isPending: membersPending,
        error: membersError,
    } = useQuery({
        queryKey: membersQueryKey,
        queryFn: () => apiClient.get<Member[]>('/api/members'),
    });

    const { data: session } = authClient.useSession();
    const canAssign =
        members?.some((m) => m.user.id === session?.user.id && m.role.split(',').includes('admin')) ?? false;

    const [view, setView] = useState<'table' | 'chart'>('table');
    const [editingArea, setEditingArea] = useState<Area | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<Area | null>(null);

    const stats = useMemo(() => {
        if (!areas) return null;
        const parentIds = new Set(areas.map((a) => a.parentId).filter((id): id is string => !!id));
        return [
            { value: areas.length, label: 'Áreas totales' },
            { value: areas.filter((a) => a.active).length, label: 'Activas' },
            { value: parentIds.size, label: 'Con sub-áreas' },
        ];
    }, [areas]);

    function startCreate() {
        setEditingArea(null);
        setShowForm(true);
    }

    function startEdit(area: Area) {
        setEditingArea(area);
        setShowForm(true);
    }

    const remove = useMutation({
        mutationFn: (id: string) => apiClient.delete<Area>(`/api/areas/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success('Área eliminada.');
            await queryClient.invalidateQueries({ queryKey: areasQueryKey });
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, active }: { id: string; active: boolean }) =>
            apiClient.patch<Area>(`/api/areas/${id}/active`, { active }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: areasQueryKey });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    const renderAreaStatus = (area: Area) =>
        can('area', 'toggleActive') ? (
            <Badge variant={area.active ? 'default' : 'outline'} asChild>
                <button
                    type="button"
                    disabled={toggleActive.isPending}
                    onClick={() => toggleActive.mutate({ id: area.id, active: !area.active })}
                >
                    {area.active ? 'Activa' : 'Inactiva'}
                </button>
            </Badge>
        ) : (
            <Badge variant={area.active ? 'default' : 'outline'}>{area.active ? 'Activa' : 'Inactiva'}</Badge>
        );

    const renderAreaActions = (area: Area) => (
        <RowActions
            label="Acciones del área"
            items={[
                ...(can('area', 'update')
                    ? [
                          {
                              label: 'Editar',
                              icon: Pencil,
                              onSelect: () => startEdit(area),
                          },
                      ]
                    : []),
                ...(can('area', 'delete')
                    ? [
                          {
                              label: 'Eliminar',
                              icon: Trash2,
                              destructive: true,
                              onSelect: () => setDeleteTarget(area),
                          },
                      ]
                    : []),
            ]}
        />
    );

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Áreas' }]}>
            <Tabs
                value={view}
                onValueChange={(value) => setView(value as 'table' | 'chart')}
                className="contents"
            >
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <h1 className="text-2xl font-semibold text-foreground">Áreas</h1>
                    <div className="flex items-center gap-2">
                        <TabsList variant="line" >
                            <TabsTrigger value="table">Tabla</TabsTrigger>
                            <TabsTrigger value="chart">Organigrama</TabsTrigger>
                        </TabsList>
                        {can('area', 'create') && (
                            <Button disabled={!isOnline} onClick={startCreate}>
                                <Plus />
                                Crear área
                            </Button>
                        )}
                    </div>
                </div>

                {stats && <StatStrip stats={stats} />}

                <ResponsiveDialog open={showForm} onOpenChange={setShowForm}>
                    <ResponsiveDialogContent size="form">
                        <AreaForm
                            area={editingArea ?? undefined}
                            areas={areas}
                            onDone={() => setShowForm(false)}
                        />
                    </ResponsiveDialogContent>
                </ResponsiveDialog>

                <TabsContent value="chart">
                    {membersError && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(membersError as ApiError).message ?? 'No se pudieron cargar los miembros.'}
                            </AlertDescription>
                        </Alert>
                    )}
                    {membersPending || isPending ? (
                        <Skeleton className="h-64 w-full" />
                    ) : (
                        areas &&
                        members && <OrgChart areas={areas} members={members} canAssign={canAssign} />
                    )}
                </TabsContent>

                <TabsContent value="table">
                    {listError && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(listError as ApiError).message ?? 'No se pudieron cargar las áreas.'}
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

                    {!isPending && (!areas || areas.length === 0) && (
                        <p className="py-8 text-center text-sm text-muted-foreground">Todavía no hay áreas.</p>
                    )}

                    {!!areas?.length && (
                        <RecordCardList>
                            {areas.map((area) => (
                                <RecordCard
                                    key={area.id}
                                    title={area.name}
                                    subtitle={<span className="font-mono text-xs">{area.code}</span>}
                                    badge={renderAreaStatus(area)}
                                    fields={[{ label: 'Descripción', value: area.description ?? '—' }]}
                                    actions={renderAreaActions(area)}
                                />
                            ))}
                        </RecordCardList>
                    )}

                    {!!areas?.length && (
                        <DesktopOnly className="rounded-lg border border-border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Acciones</TableHead>
                                        <TableHead>Código</TableHead>
                                        <TableHead>Nombre</TableHead>
                                        <TableHead>Descripción</TableHead>
                                        <TableHead>Estado</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                    {areas.map((area) => (
                                        <MotionTableRow variants={rowFade} key={area.id}>
                                            <TableCell>{renderAreaActions(area)}</TableCell>
                                            <TableCell className="font-mono text-xs">{area.code}</TableCell>
                                            <TableCell>{area.name}</TableCell>
                                            <TableCell className="text-muted-foreground">
                                                {area.description ?? '—'}
                                            </TableCell>
                                            <TableCell>{renderAreaStatus(area)}</TableCell>
                                        </MotionTableRow>
                                    ))}
                                </MotionTableBody>
                            </Table>
                        </DesktopOnly>
                    )}
                </TabsContent>
            </Tabs>

            <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar {deleteTarget?.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Esta acción no se puede deshacer. Sus sub-áreas quedan sin área padre y sus miembros
                            sin área asignada.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={remove.isPending}
                            onClick={() => deleteTarget && remove.mutate(deleteTarget.id)}
                        >
                            {remove.isPending ? 'Eliminando…' : 'Eliminar'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AppLayout>
    );
}
