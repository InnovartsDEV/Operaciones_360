import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Member } from '@repo/shared';
import { AlertCircle, KeyRound, Mail, Pencil, Trash2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { authClient } from '../lib/auth-client';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { rolesQueryOptions, usePermissions } from '../lib/permissions';
import { AppLayout } from '../components/AppLayout';
import { InviteMemberForm } from '../components/forms/InviteMemberForm';
import { AddMemberForm } from '../components/forms/AddMemberForm';
import { MemberUserForm } from '../components/forms/MemberUserForm';
import { MemberPasswordForm } from '../components/forms/MemberPasswordForm';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../components/ui/table';
import { MotionTableBody, MotionTableRow } from '../components/motion-table';
import { rowFade, rowStagger } from '../lib/motion';
import { Dialog, DialogContent } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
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

export const Route = createFileRoute('/members')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, ['member', 'invitation']);
    },
    component: MembersPage,
});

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

function MembersPage() {
    const queryClient = useQueryClient();
    const { data: activeOrganization } = authClient.useActiveOrganization();
    const { data: session } = authClient.useSession();
    const { can } = usePermissions();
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

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Miembros' }]}>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold text-foreground">Miembros</h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Invita por correo, agrega un usuario registrado o crea la cuenta del miembro directamente.
                    </p>
                </div>
                <div className="flex gap-2">
                    {can('member', 'create') && (
                        <Button variant="outline" onClick={() => setShowAdd(true)}>
                            <UserPlus />
                            Agregar miembro
                        </Button>
                    )}
                    {can('invitation', 'create') && (
                        <Button onClick={() => setShowInvite(true)}>
                            <Mail />
                            Invitar miembro
                        </Button>
                    )}
                </div>
            </div>

            <Dialog open={showInvite} onOpenChange={setShowInvite}>
                <DialogContent className="sm:max-w-md">
                    <InviteMemberForm roles={assignableRoles} organizationId={organizationId} onDone={() => setShowInvite(false)} />
                </DialogContent>
            </Dialog>

            <Dialog open={showAdd} onOpenChange={setShowAdd}>
                <DialogContent className="sm:max-w-md">
                    <AddMemberForm roles={assignableRoles} onDone={() => setShowAdd(false)} />
                </DialogContent>
            </Dialog>

            <Dialog open={!!editTarget} onOpenChange={(open) => !open && setEditTarget(null)}>
                <DialogContent className="sm:max-w-md">
                    {editTarget && <MemberUserForm member={editTarget} onDone={() => setEditTarget(null)} />}
                </DialogContent>
            </Dialog>

            <Dialog open={!!passwordTarget} onOpenChange={(open) => !open && setPasswordTarget(null)}>
                <DialogContent className="sm:max-w-md">
                    {passwordTarget && (
                        <MemberPasswordForm member={passwordTarget} onDone={() => setPasswordTarget(null)} />
                    )}
                </DialogContent>
            </Dialog>

            {pendingInvitations.length > 0 && (
                <section className="flex flex-col gap-2">
                    <h2 className="text-sm font-medium text-muted-foreground">Invitaciones pendientes</h2>
                    <div className="rounded-lg border border-border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Correo</TableHead>
                                    <TableHead>Rol</TableHead>
                                    <TableHead>Enviada</TableHead>
                                    <TableHead className="text-right">Acciones</TableHead>
                                </TableRow>
                            </TableHeader>
                            <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                {pendingInvitations.map((invitation) => (
                                    <MotionTableRow variants={rowFade} key={invitation.id}>
                                        <TableCell>{invitation.email}</TableCell>
                                        <TableCell>
                                            <Badge variant="secondary">{invitation.role}</Badge>
                                        </TableCell>
                                        <TableCell className="text-muted-foreground">
                                            {new Date(invitation.createdAt).toLocaleDateString()}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {can('invitation', 'cancel') && (
                                                <Button
                                                    variant="ghost"
                                                    size="icon-sm"
                                                    className="text-destructive hover:text-destructive"
                                                    disabled={cancelInvitation.isPending}
                                                    onClick={() => cancelInvitation.mutate(invitation.id)}
                                                >
                                                    <Trash2 />
                                                    <span className="sr-only">Cancelar invitación</span>
                                                </Button>
                                            )}
                                        </TableCell>
                                    </MotionTableRow>
                                ))}
                            </MotionTableBody>
                        </Table>
                    </div>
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
                <div className="flex flex-col gap-2">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                </div>
            )}

            {!isPending && (!members || members.length === 0) && (
                <p className="py-8 text-center text-sm text-muted-foreground">Todavía no hay miembros.</p>
            )}

            {!!members?.length && (
                <div className="rounded-lg border border-border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Nombre</TableHead>
                                <TableHead>Correo</TableHead>
                                <TableHead>Rol</TableHead>
                                <TableHead>Desde</TableHead>
                                <TableHead className="text-right">Acciones</TableHead>
                            </TableRow>
                        </TableHeader>
                        <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                            {members.map((member) => {
                                const isSelf = member.userId === session?.user.id;
                                return (
                                <MotionTableRow variants={rowFade} key={member.id}>
                                    <TableCell>{member.user.name}</TableCell>
                                    <TableCell className="text-muted-foreground">{member.user.email}</TableCell>
                                    <TableCell>
                                        {!isSelf && can('member', 'update') ? (
                                            <Select
                                                value={member.role}
                                                onValueChange={(role) =>
                                                    changeRole.mutate({ memberId: member.id, role })
                                                }
                                                disabled={changeRole.isPending}
                                            >
                                                <SelectTrigger size="sm" className="w-36">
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
                                        )}
                                    </TableCell>
                                    <TableCell className="text-muted-foreground">
                                        {new Date(member.createdAt).toLocaleDateString()}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        {can('member', 'updateUser') && (
                                            <Button
                                                variant="ghost"
                                                size="icon-sm"
                                                title="Editar datos"
                                                onClick={() => setEditTarget(member)}
                                            >
                                                <Pencil />
                                                <span className="sr-only">Editar datos</span>
                                            </Button>
                                        )}
                                        {!isSelf && can('member', 'setPassword') && (
                                            <Button
                                                variant="ghost"
                                                size="icon-sm"
                                                title="Restablecer contraseña"
                                                onClick={() => setPasswordTarget(member)}
                                            >
                                                <KeyRound />
                                                <span className="sr-only">Restablecer contraseña</span>
                                            </Button>
                                        )}
                                        {!isSelf && can('member', 'delete') && (
                                            <Button
                                                variant="ghost"
                                                size="icon-sm"
                                                className="text-destructive hover:text-destructive"
                                                onClick={() => setRemoveTarget(member)}
                                            >
                                                <Trash2 />
                                                <span className="sr-only">Eliminar miembro</span>
                                            </Button>
                                        )}
                                    </TableCell>
                                </MotionTableRow>
                                );
                            })}
                        </MotionTableBody>
                    </Table>
                </div>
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
