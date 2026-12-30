import { statusBadgeClass } from '@/lib/tone-colors';
import { EmptyState } from '@/components/empty-state';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Driver, DriverCrewMember, FleetOwnerFilter, TransportationCompany } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle, Mail, KeyRound, Users, CheckCircle, Building2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { usePermissions } from '../../../../lib/permissions';
import { AppLayout } from '../../../../components/AppLayout';
import { DriverForm, DriverCrewMemberForm, DriverPortalAccessForm, schedulingKeys, useDriverCrewMembers } from '../../scheduling';
import { ClientFleetBadge, FleetOwnerSelect } from '../../../../components/client-fleet/FleetOwnerSelect';
import { StatStrip } from '../../../../components/StatStrip';
import { Button } from '../../../../components/ui/button';
import { Badge } from '../../../../components/ui/badge';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../../../../components/ui/table';
import { MotionTableBody, MotionTableRow } from '../../../../components/motion-table';
import { DesktopOnly, RecordCard, RecordCardList } from '../../../../components/record-card';
import { TruncatedText } from '../../../../components/truncated-text';
import { rowFade, rowStagger } from '../../../../lib/motion';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../../../../components/ui/tabs';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../../../../components/ui/alert-dialog';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { RowActions } from '../../../../components/row-actions';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

export function DriversPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const isOnline = useOnlineStatus();
    const [owner, setOwner] = useState<FleetOwnerFilter>('own');
    const {
        data: drivers,
        isPending,
        error,
    } = useQuery({
        queryKey: schedulingKeys.driversByOwner(owner),
        queryFn: () => apiClient.get<Driver[]>(`/api/drivers?owner=${owner}`),
    });

    const { data: companies } = useQuery({
        queryKey: schedulingKeys.transportationCompanies(),
        queryFn: () => apiClient.get<TransportationCompany[]>('/api/carriers'),
    });

    const { data: crewMembers, isPending: crewMembersPending, error: crewMembersError } = useDriverCrewMembers();

    const companyNameById = new Map((companies ?? []).map((c) => [c.id, c.name]));
    const driverNameById = new Map((drivers ?? []).map((d) => [d.id, d.name]));

    const [tab, setTab] = useState<'conductores' | 'tripulacion'>('conductores');

    const [editingDriver, setEditingDriver] = useState<Driver | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<Driver | null>(null);
    const [inviteTarget, setInviteTarget] = useState<Driver | null>(null);
    const [accessTarget, setAccessTarget] = useState<Driver | null>(null);

    const [editingCrewMember, setEditingCrewMember] = useState<DriverCrewMember | null>(null);
    const [showCrewMemberForm, setShowCrewMemberForm] = useState(false);
    const [deleteCrewMemberTarget, setDeleteCrewMemberTarget] = useState<DriverCrewMember | null>(null);

    const stats = useMemo(() => {
        if (!drivers) return null;
        return [
            {
                value: drivers.length,
                label: 'Conductores totales',
                icon: <Users className="size-3.5 shrink-0" />,
            },
            {
                value: drivers.filter((d) => d.isActive).length,
                label: 'Activos',
                icon: <CheckCircle className="size-3.5 shrink-0" />,
            },
            {
                value: drivers.filter((d) => d.companyId).length,
                label: 'Con empresa asociada',
                icon: <Building2 className="size-3.5 shrink-0" />,
            },
        ];
    }, [drivers]);

    function startCreate() {
        setEditingDriver(null);
        setShowForm(true);
    }

    function startEdit(driver: Driver) {
        setEditingDriver(driver);
        setShowForm(true);
    }

    const remove = useMutation({
        mutationFn: (id: string) => apiClient.delete<Driver>(`/api/drivers/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success('Conductor eliminado.');
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.drivers() });
        },
    });

    const invitePortal = useMutation({
        mutationFn: (id: string) =>
            apiClient.post<{ userId: string; resent: boolean }>(`/api/drivers/${id}/portal-access`, {}),
        onSuccess: async ({ resent }) => {
            toast.success(resent ? 'Invitación reenviada.' : 'Acceso a la app enviado.');
            setInviteTarget(null);
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.drivers() });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo enviar el acceso a la app.');
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
            apiClient.patch<Driver>(`/api/drivers/${id}/active`, { isActive }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.drivers() });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    function startCreateCrewMember() {
        setEditingCrewMember(null);
        setShowCrewMemberForm(true);
    }

    function startEditCrewMember(member: DriverCrewMember) {
        setEditingCrewMember(member);
        setShowCrewMemberForm(true);
    }

    const removeCrewMember = useMutation({
        mutationFn: (id: string) => apiClient.delete<DriverCrewMember>(`/api/crew-members/${id}`),
        onSuccess: async () => {
            setDeleteCrewMemberTarget(null);
            toast.success('Miembro eliminado.');
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: schedulingKeys.driverCrewMembers() }),
                queryClient.invalidateQueries({ queryKey: schedulingKeys.drivers() }),
            ]);
        },
    });

    const renderDriverStatus = (driver: Driver) =>
        can('driver', 'toggleActive') ? (
            <Badge variant="outline" className={statusBadgeClass(driver.isActive)} asChild>
                <button
                    type="button"
                    disabled={toggleActive.isPending}
                    onClick={() =>
                        toggleActive.mutate({
                            id: driver.id,
                            isActive: !driver.isActive,
                        })
                    }
                >
                    {driver.isActive ? 'Activo' : 'Inactivo'}
                </button>
            </Badge>
        ) : (
            <Badge variant="outline" className={statusBadgeClass(driver.isActive)}>{driver.isActive ? 'Activo' : 'Inactivo'}</Badge>
        );

    const renderDriverActions = (driver: Driver) =>
        driver.clientId ? null : (
        <RowActions
            label="Acciones del conductor"
            items={[
                ...(can('driver', 'update')
                    ? [
                          {
                              label: 'Editar',
                              icon: Pencil,
                              onSelect: () => startEdit(driver),
                          },
                      ]
                    : []),
                ...(can('driver', 'invitePortal') && driver.isActive
                    ? [
                          {
                              label: driver.userId ? 'Restablecer acceso' : 'Invitación a la app',
                              icon: Mail,
                              disabled: !isOnline,
                              onSelect: () => setInviteTarget(driver),
                          },
                          {
                              label: driver.userId ? 'Cambiar contraseña' : 'Usuario y contraseña',
                              icon: KeyRound,
                              disabled: !isOnline,
                              onSelect: () => setAccessTarget(driver),
                          },
                      ]
                    : []),
                ...(can('driver', 'delete')
                    ? [
                          {
                              label: 'Eliminar',
                              icon: Trash2,
                              destructive: true,
                              onSelect: () => setDeleteTarget(driver),
                          },
                      ]
                    : []),
            ]}
        />
        );

    const renderCrewMemberActions = (member: DriverCrewMember) => (
        <RowActions
            label="Acciones del tripulante"
            items={[
                ...(can('driver', 'update')
                    ? [
                          {
                              label: 'Editar',
                              icon: Pencil,
                              onSelect: () => startEditCrewMember(member),
                          },
                      ]
                    : []),
                ...(can('driver', 'delete')
                    ? [
                          {
                              label: 'Eliminar',
                              icon: Trash2,
                              destructive: true,
                              onSelect: () => setDeleteCrewMemberTarget(member),
                          },
                      ]
                    : []),
            ]}
        />
    );

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Conductores' }]}>
            <Tabs value={tab} onValueChange={(value) => setTab(value as typeof tab)} className="contents">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <h1 className="text-2xl font-semibold text-foreground">
                        {tab === 'conductores' ? 'Conductores' : 'Tripulación'}
                    </h1>
                    <div className="flex flex-wrap items-center gap-2">
                        <TabsList variant="line" className="hidden md:inline-flex">
                            <TabsTrigger value="conductores">Conductores</TabsTrigger>
                            <TabsTrigger value="tripulacion">Tripulación</TabsTrigger>
                        </TabsList>
                        {tab === 'conductores' && <FleetOwnerSelect value={owner} onChange={setOwner} />}
                        {tab === 'conductores'
                            ? can('driver', 'create') && (
                                  <Button disabled={!isOnline} onClick={startCreate}>
                                      <Plus />
                                      Crear conductor
                                  </Button>
                              )
                            : can('driver', 'create') && (
                                  <Button disabled={!isOnline} onClick={startCreateCrewMember}>
                                      <Plus />
                                      Crear miembro
                                  </Button>
                              )}
                    </div>
                </div>
                <TabsContent value="conductores" className="flex flex-col gap-4">
                    {stats && <StatStrip stats={stats} />}

                    <ResponsiveDialog open={showForm} onOpenChange={setShowForm}>
                        <ResponsiveDialogContent size="form">
                            <DriverForm
                                driver={editingDriver ?? undefined}
                                companies={companies}
                                onDone={() => setShowForm(false)}
                            />
                        </ResponsiveDialogContent>
                    </ResponsiveDialog>

                    {error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(error as ApiError).message ?? 'No se pudieron cargar los conductores.'}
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

                    {!isPending && (!drivers || drivers.length === 0) && (
                        <EmptyState
                            title="Todavía no hay conductores"
                            description="Crea el primer conductor para asignarlo a tus vehículos."
                        />
                    )}

                    {!!drivers?.length && (
                        <RecordCardList>
                            {drivers.map((driver) => (
                                <RecordCard
                                    key={driver.id}
                                    title={driver.name}
                                    subtitle={
                                        <span className="flex flex-wrap items-center gap-1.5">
                                            <span className="font-mono text-xs">
                                                {driver.typeDocument} {driver.numberDocument}
                                            </span>
                                            {driver.clientId && <ClientFleetBadge clientName={driver.clientName} />}
                                        </span>
                                    }
                                    badge={renderDriverStatus(driver)}
                                    fields={[
                                        { label: 'Correo', value: driver.email ?? '—' },
                                        { label: 'Teléfono', value: driver.phone || '—' },
                                        { label: 'App', value: driver.userId ? 'Con acceso' : 'Sin acceso' },
                                        {
                                            label: 'Empresa',
                                            value: driver.companyId
                                                ? (companyNameById.get(driver.companyId) ?? '—')
                                                : '—',
                                        },
                                    ]}
                                    actions={renderDriverActions(driver)}
                                />
                            ))}
                        </RecordCardList>
                    )}

                    {!!drivers?.length && (
                        <DesktopOnly className="rounded-lg border border-border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Acciones</TableHead>
                                        <TableHead>Nombre</TableHead>
                                        <TableHead>Documento</TableHead>
                                        <TableHead>Contacto</TableHead>
                                        <TableHead>Empresa</TableHead>
                                        <TableHead>App</TableHead>
                                        <TableHead>Estado</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                    {drivers.map((driver) => (
                                        <MotionTableRow variants={rowFade} key={driver.id}>
                                            <TableCell>{renderDriverActions(driver)}</TableCell>
                                            <TableCell>
                                                <div className="flex flex-col gap-1">
                                                    <TruncatedText value={driver.name} width="max-w-48" />
                                                    {driver.clientId && <ClientFleetBadge clientName={driver.clientName} />}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <TruncatedText
                                                    value={`${driver.typeDocument} ${driver.numberDocument}`}
                                                    width="max-w-40"
                                                    className="font-mono text-xs text-muted-foreground"
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <TruncatedText
                                                    value={[driver.email, driver.phone].filter(Boolean).join(' · ') || '—'}
                                                    width="max-w-56"
                                                    className="text-muted-foreground"
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <TruncatedText
                                                    value={
                                                        driver.companyId ? companyNameById.get(driver.companyId) : null
                                                    }
                                                    width="max-w-45"
                                                    className="text-muted-foreground"
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant="outline" className={statusBadgeClass(Boolean(driver.userId))}>
                                                    {driver.userId ? 'Con acceso' : 'Sin acceso'}
                                                </Badge>
                                            </TableCell>
                                            <TableCell>{renderDriverStatus(driver)}</TableCell>
                                        </MotionTableRow>
                                    ))}
                                </MotionTableBody>
                            </Table>
                        </DesktopOnly>
                    )}

                    <ResponsiveDialog open={!!accessTarget} onOpenChange={(open) => !open && setAccessTarget(null)}>
                        <ResponsiveDialogContent size="form">
                            {accessTarget && (
                                <DriverPortalAccessForm driver={accessTarget} onDone={() => setAccessTarget(null)} />
                            )}
                        </ResponsiveDialogContent>
                    </ResponsiveDialog>

                    <AlertDialog open={!!inviteTarget} onOpenChange={(open) => !open && setInviteTarget(null)}>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>
                                    {inviteTarget?.userId ? 'Reenviar invitación' : 'Dar acceso a la app'}
                                </AlertDialogTitle>
                                <AlertDialogDescription>
                                    Enviaremos a {inviteTarget?.email} un enlace para crear su contraseña y entrar a la
                                    app de conductores.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction
                                    disabled={invitePortal.isPending}
                                    onClick={(event) => {
                                        event.preventDefault();
                                        if (inviteTarget) invitePortal.mutate(inviteTarget.id);
                                    }}
                                >
                                    {invitePortal.isPending ? 'Enviando…' : 'Enviar'}
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>

                    <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>¿Eliminar {deleteTarget?.name}?</AlertDialogTitle>
                                <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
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
                </TabsContent>

                <TabsContent value="tripulacion" className="flex flex-col gap-4">
                    <ResponsiveDialog open={showCrewMemberForm} onOpenChange={setShowCrewMemberForm}>
                        <ResponsiveDialogContent size="form">
                            <DriverCrewMemberForm
                                member={editingCrewMember ?? undefined}
                                drivers={drivers}
                                onDone={() => setShowCrewMemberForm(false)}
                            />
                        </ResponsiveDialogContent>
                    </ResponsiveDialog>

                    {crewMembersError && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(crewMembersError as ApiError).message ?? 'No se pudo cargar la tripulación.'}
                            </AlertDescription>
                        </Alert>
                    )}

                    {crewMembersPending && (
                        <div className="flex flex-col gap-2">
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-10 w-full" />
                        </div>
                    )}

                    {!crewMembersPending && (!crewMembers || crewMembers.length === 0) && (
                        <EmptyState
                            title="Todavía no hay miembros de tripulación"
                            description="Registra tripulantes para completar las rutas."
                        />
                    )}

                    {!!crewMembers?.length && (
                        <RecordCardList>
                            {crewMembers.map((member) => (
                                <RecordCard
                                    key={member.id}
                                    title={member.name}
                                    subtitle={<span className="font-mono text-xs">{member.documentNumber}</span>}
                                    fields={[
                                        { label: 'Rol', value: member.role ?? '—' },
                                        {
                                            label: 'Conductor',
                                            value: member.driverId
                                                ? (driverNameById.get(member.driverId) ?? '—')
                                                : 'Sin asignar',
                                        },
                                    ]}
                                    actions={renderCrewMemberActions(member)}
                                />
                            ))}
                        </RecordCardList>
                    )}

                    {!!crewMembers?.length && (
                        <DesktopOnly className="rounded-lg border border-border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Acciones</TableHead>
                                        <TableHead>Nombre</TableHead>
                                        <TableHead>Cédula</TableHead>
                                        <TableHead>Rol</TableHead>
                                        <TableHead>Correo</TableHead>
                                        <TableHead>Conductor asignado</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                    {crewMembers.map((member) => (
                                        <MotionTableRow variants={rowFade} key={member.id}>
                                            <TableCell>{renderCrewMemberActions(member)}</TableCell>
                                            <TableCell>
                                                <TruncatedText value={member.name} width="max-w-48" />
                                            </TableCell>
                                            <TableCell>
                                                <TruncatedText
                                                    value={member.documentNumber}
                                                    width="max-w-40"
                                                    className="font-mono text-xs text-muted-foreground"
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <TruncatedText
                                                    value={member.role}
                                                    width="max-w-32"
                                                    className="text-muted-foreground"
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <TruncatedText
                                                    value={member.email}
                                                    width="max-w-56"
                                                    className="text-muted-foreground"
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <TruncatedText
                                                    value={
                                                        member.driverId
                                                            ? (driverNameById.get(member.driverId) ?? '—')
                                                            : 'Sin asignar'
                                                    }
                                                    width="max-w-45"
                                                    className="text-muted-foreground"
                                                />
                                            </TableCell>
                                        </MotionTableRow>
                                    ))}
                                </MotionTableBody>
                            </Table>
                        </DesktopOnly>
                    )}

                    <AlertDialog
                        open={!!deleteCrewMemberTarget}
                        onOpenChange={(open) => !open && setDeleteCrewMemberTarget(null)}
                    >
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>¿Eliminar {deleteCrewMemberTarget?.name}?</AlertDialogTitle>
                                <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction
                                    disabled={removeCrewMember.isPending}
                                    onClick={() =>
                                        deleteCrewMemberTarget && removeCrewMember.mutate(deleteCrewMemberTarget.id)
                                    }
                                >
                                    {removeCrewMember.isPending ? 'Eliminando…' : 'Eliminar'}
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </TabsContent>
            </Tabs>
        </AppLayout>
    );
}
