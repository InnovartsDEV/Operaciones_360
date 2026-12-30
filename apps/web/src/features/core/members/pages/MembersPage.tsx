import { EmptyState } from '@/components/empty-state';
import { formatDate } from '@/lib/date-time';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Member } from '@repo/shared';
import { AlertCircle, KeyRound, Mail, Pencil, Trash2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { authClient } from '../../../../lib/auth-client';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { rolesQueryOptions, usePermissions } from '../../../../lib/permissions';
import { AppLayout } from '../../../../components/AppLayout';
import { InviteMemberForm } from '../components/InviteMemberForm';
import { AddMemberForm } from '../components/AddMemberForm';
import { MemberUserForm } from '../components/MemberUserForm';
import { MemberPasswordForm } from '../components/MemberPasswordForm';
import { Button } from '../../../../components/ui/button';
import { Badge } from '../../../../components/ui/badge';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../../../../components/ui/table';
import { MotionTableBody, MotionTableRow } from '../../../../components/motion-table';
import { DesktopOnly, RecordCard, RecordCardList } from '../../../../components/record-card';
import { rowFade, rowStagger } from '../../../../lib/motion';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../../../../components/ui/alert-dialog';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { RowActions } from '../../../../components/row-actions';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

type Invitation = {
    id: string;
    email: string;
    role: string;
    status: string;
    organizationId: string;
    createdAt: string;
};

function errorMessage(error: unknown) {
    return (error as { message?: string }).message ?? 'Ocurrió un error.';
}

export function MembersPage() {
    const queryClient = useQueryClient();
    const { data: activeOrganization } = authClient.useActiveOrganization();
    const { data: session } = authClient.useSession();
    const { can } = usePermissions();
    const isOnline = useOnlineStatus();
    const organizationId = activeOrganization?.id;

    const {
        data: members,
        isPending,
        error,
    } = useQuery({
        queryKey: ['members'],
        queryFn: () => apiClient.get<Member[]>('/api/members'),
    });

    const { data: roles } = useQuery(rolesQueryOptions(organizationId));
    const assignableRoles = roles?.filter((role) => role.active);
    const canSeeInvitations = can('invitation', 'create') || can('invitation', 'cancel');

    const { data: invitations } = useQuery({
        queryKey: ['invitations'],
        queryFn: async () => {
            const { data, error } = await authClient.organization.listInvitations({
                query: { organizationId },
            });
            if (error) throw error;
            return data as unknown as Invitation[];
        },
        enabled: !!organizationId && canSeeInvitations,
    });

    const [showInvite, setShowInvite] = useState(false);
    const [showAdd, setShowAdd] = useState(false);
    const [removeTarget, setRemoveTarget] = useState<Member | null>(null);
    const [editTarget, setEditTarget] = useState<Member | null>(null);
    const [passwordTarget, setPasswordTarget] = useState<Member | null>(null);

    const changeRole = useMutation({
        mutationFn: async ({ memberId, role }: { memberId: string; role: string }) => {
            const { error } = await authClient.organization.updateMemberRole({
                memberId,
                role,
                organizationId,
            });
            if (error) throw error;
        },
        onSuccess: async () => {
            toast.success('Rol actualizado.');
            await queryClient.invalidateQueries({ queryKey: ['members'] });
        },
        onError: (mutationError) => toast.error(errorMessage(mutationError)),
    });

    const remove = useMutation({
        mutationFn: async (memberId: string) => {
            const { error } = await authClient.organization.removeMember({
                memberIdOrEmail: memberId,
                organizationId,
            });
            if (error) throw error;
        },
        onSuccess: async () => {
            setRemoveTarget(null);
            toast.success('Miembro eliminado.');
            await queryClient.invalidateQueries({ queryKey: ['members'] });
        },
        onError: (mutationError) => toast.error(errorMessage(mutationError)),
    });

    const cancelInvitation = useMutation({
        mutationFn: async (invitationId: string) => {
            const { error } = await authClient.organization.cancelInvitation({ invitationId });
            if (error) throw error;
        },
        onSuccess: async () => {
            toast.success('Invitación cancelada.');
            await queryClient.invalidateQueries({ queryKey: ['invitations'] });
        },
        onError: (mutationError) => toast.error(errorMessage(mutationError)),
    });

    const pendingInvitations = (invitations ?? []).filter((invitation) => invitation.status === 'pending');

    const renderInvitationActions = (invitationId: string) => (
        <RowActions
            label="Acciones de la invitación"
            items={[
                ...(can('invitation', 'cancel')
                    ? [
                          {
                              label: 'Cancelar invitación',
                              icon: Trash2,
                              destructive: true,
                              disabled: cancelInvitation.isPending,
                              onSelect: () => cancelInvitation.mutate(invitationId),
                          },
                      ]
                    : []),
            ]}
        />
    );

    const renderMemberRole = (member: Member, isSelf: boolean) =>
        !isSelf && can('member', 'update') ? (
            <Select
                value={member.role}
                onValueChange={(role) => changeRole.mutate({ memberId: member.id, role })}
                disabled={changeRole.isPending}
            >
                <SelectTrigger
                    size="sm"
                    className="w-36"
                    aria-label={`Rol de ${member.user.name}`}
                >
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    {assignableRoles?.map((item) => (
                        <SelectItem key={item.name} value={item.name}>
                            {item.name}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        ) : (
            <Badge variant="secondary">{member.role}</Badge>
        );

    const renderMemberActions = (member: Member, isSelf: boolean) => (
        <RowActions
            label="Acciones del miembro"
            items={[
                ...(can('member', 'updateUser')
                    ? [
                          {
                              label: 'Editar datos',
                              icon: Pencil,
                              onSelect: () => setEditTarget(member),
                          },
                      ]
                    : []),
                ...(!isSelf && can('member', 'setPassword')
                    ? [
                          {
                              label: 'Restablecer contraseña',
                              icon: KeyRound,
                              onSelect: () => setPasswordTarget(member),
                          },
                      ]
                    : []),
                ...(!isSelf && can('member', 'delete')
                    ? [
                          {
                              label: 'Eliminar miembro',
                              icon: Trash2,
                              destructive: true,
                              onSelect: () => setRemoveTarget(member),
                          },
                      ]
                    : []),
            ]}
        />
    );

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Miembros' }]}>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold text-foreground">Miembros</h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Invita por correo, agrega un usuario registrado o crea la cuenta del miembro directamente.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    {can('member', 'create') && (
                        <Button disabled={!isOnline} variant="outline" onClick={() => setShowAdd(true)}>
                            <UserPlus />
                            Agregar miembro
                        </Button>
                    )}
                    {can('invitation', 'create') && (
                        <Button disabled={!isOnline} onClick={() => setShowInvite(true)}>
                            <Mail />
                            Invitar miembro
                        </Button>
                    )}
                </div>
            </div>

            <ResponsiveDialog open={showInvite} onOpenChange={setShowInvite}>
                <ResponsiveDialogContent size="form">
                    <InviteMemberForm roles={assignableRoles} organizationId={organizationId} onDone={() => setShowInvite(false)} />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={showAdd} onOpenChange={setShowAdd}>
                <ResponsiveDialogContent size="form">
                    <AddMemberForm roles={assignableRoles} onDone={() => setShowAdd(false)} />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!editTarget} onOpenChange={(open) => !open && setEditTarget(null)}>
                <ResponsiveDialogContent size="form">
                    {editTarget && <MemberUserForm member={editTarget} onDone={() => setEditTarget(null)} />}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!passwordTarget} onOpenChange={(open) => !open && setPasswordTarget(null)}>
                <ResponsiveDialogContent size="form">
                    {passwordTarget && (
                        <MemberPasswordForm member={passwordTarget} onDone={() => setPasswordTarget(null)} />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            {pendingInvitations.length > 0 && (
                <section className="flex flex-col gap-2">
                    <h2 className="text-sm font-medium text-muted-foreground">Invitaciones pendientes</h2>
                    <RecordCardList>
                        {pendingInvitations.map((invitation) => (
                            <RecordCard
                                key={invitation.id}
                                title={invitation.email}
                                badge={<Badge variant="secondary">{invitation.role}</Badge>}
                                fields={[
                                    { label: 'Enviada', value: formatDate(invitation.createdAt) },
                                ]}
                                actions={renderInvitationActions(invitation.id)}
                            />
                        ))}
                    </RecordCardList>
                    <DesktopOnly className="rounded-lg border border-border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Acciones</TableHead>
                                    <TableHead>Correo</TableHead>
                                    <TableHead>Rol</TableHead>
                                    <TableHead>Enviada</TableHead>
                                </TableRow>
                            </TableHeader>
                            <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                {pendingInvitations.map((invitation) => (
                                    <MotionTableRow variants={rowFade} key={invitation.id}>
                                        <TableCell>{renderInvitationActions(invitation.id)}</TableCell>
                                        <TableCell>{invitation.email}</TableCell>
                                        <TableCell>
                                            <Badge variant="secondary">{invitation.role}</Badge>
                                        </TableCell>
                                        <TableCell className="text-muted-foreground">
                                            {formatDate(invitation.createdAt)}
                                        </TableCell>
                                    </MotionTableRow>
                                ))}
                            </MotionTableBody>
                        </Table>
                    </DesktopOnly>
                </section>
            )}

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar los miembros.'}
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

            {!isPending && (!members || members.length === 0) && (
                <EmptyState
                    title="Todavía no hay miembros"
                    description="Invita a tu equipo para que colabore en la organización."
                />
            )}

            {!!members?.length && (
                <RecordCardList>
                    {members.map((member) => {
                        const isSelf = member.userId === session?.user.id;
                        return (
                            <RecordCard
                                key={member.id}
                                title={member.user.name}
                                subtitle={member.user.email}
                                fields={[
                                    { label: 'Rol', value: renderMemberRole(member, isSelf) },
                                    { label: 'Desde', value: formatDate(member.createdAt) },
                                ]}
                                actions={renderMemberActions(member, isSelf)}
                            />
                        );
                    })}
                </RecordCardList>
            )}

            {!!members?.length && (
                <DesktopOnly className="rounded-lg border border-border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Acciones</TableHead>
                                <TableHead>Nombre</TableHead>
                                <TableHead>Correo</TableHead>
                                <TableHead>Rol</TableHead>
                                <TableHead>Desde</TableHead>
                            </TableRow>
                        </TableHeader>
                        <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                            {members.map((member) => {
                                const isSelf = member.userId === session?.user.id;
                                return (
                                <MotionTableRow variants={rowFade} key={member.id}>
                                    <TableCell>{renderMemberActions(member, isSelf)}</TableCell>
                                    <TableCell>{member.user.name}</TableCell>
                                    <TableCell className="text-muted-foreground">{member.user.email}</TableCell>
                                    <TableCell>{renderMemberRole(member, isSelf)}</TableCell>
                                    <TableCell className="text-muted-foreground">
                                        {formatDate(member.createdAt)}
                                    </TableCell>
                                </MotionTableRow>
                                );
                            })}
                        </MotionTableBody>
                    </Table>
                </DesktopOnly>
            )}

            <AlertDialog open={!!removeTarget} onOpenChange={(open) => !open && setRemoveTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar a {removeTarget?.user.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Perderá el acceso a esta organización. Esta acción no se puede deshacer.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={remove.isPending}
                            onClick={() => removeTarget && remove.mutate(removeTarget.id)}
                        >
                            {remove.isPending ? 'Eliminando…' : 'Eliminar'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AppLayout>
    );
}
