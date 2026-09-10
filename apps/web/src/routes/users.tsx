import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { User } from '@repo/shared';
import { AlertCircle, KeyRound, Lock, Unlock } from 'lucide-react';
import { toast } from 'sonner';
import { authClient } from '../lib/auth-client';
import { requireSuperAdmin } from '../lib/route-guards';
import { AppLayout } from '../components/AppLayout';
import { BanUserForm, adminUsersQueryKey } from '../components/forms/BanUserForm';
import { UserSessionsDialog } from '../components/UserSessionsDialog';
import { apiClient, ApiError } from '../lib/api-client';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../components/ui/table';
import { MotionTableBody, MotionTableRow } from '../components/motion-table';
import { DesktopOnly, RecordCard, RecordCardList } from '../components/record-card';
import { rowFade, rowStagger } from '../lib/motion';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { OfflineOrSkeleton } from '../components/pwa/OfflineOrSkeleton';

export const Route = createFileRoute('/users')({
    beforeLoad: async ({ context }) => {
        await requireSuperAdmin(context.queryClient);
    },
    component: UsersPage,
});

function UsersPage() {
    const queryClient = useQueryClient();
    const {
        data: usersResult,
        isPending,
        error,
    } = useQuery({
        queryKey: adminUsersQueryKey,
        queryFn: async () => {
            const { data, error } = await authClient.admin.listUsers({ query: { limit: 100 } });
            if (error) throw error;
            return data as unknown as { users: User[] };
        },
    });

    const { data: organizationsByUser } = useQuery({
        queryKey: ['admin-users-organizations'],
        queryFn: () =>
            apiClient.get<Record<string, { id: string; name: string }[]>>(
                '/api/admin/users/organizations',
            ),
    });

    const orgNamesFor = (userId: string) =>
        organizationsByUser?.[userId]?.map((org) => org.name).join(', ') || '—';

    const [banTarget, setBanTarget] = useState<User | null>(null);
    const [sessionsTarget, setSessionsTarget] = useState<User | null>(null);

    const unban = useMutation({
        mutationFn: (userId: string) => apiClient.post(`/api/admin/users/${userId}/unban`),
        onSuccess: async () => {
            toast.success('Usuario reactivado.');
            await queryClient.invalidateQueries({ queryKey: adminUsersQueryKey });
        },
        onError: (mutationError) => {
            toast.error((mutationError as ApiError).message ?? 'No se pudo reactivar el usuario.');
        },
    });

    const users = usersResult?.users ?? [];

    const renderUserStatus = (user: User) => (
        <>
            <Badge variant={user.banned ? 'destructive' : 'default'}>
                {user.banned ? 'Desactivado' : 'Activo'}
            </Badge>
            {user.banned && user.banExpires && (
                <span className="ml-2 text-xs text-muted-foreground">
                    hasta {new Date(user.banExpires).toLocaleString()}
                </span>
            )}
        </>
    );

    const renderUserActions = (user: User) => (
        <>
            <Button variant="ghost" size="icon-sm" title="Sesiones activas" onClick={() => setSessionsTarget(user)}>
                <KeyRound />
                <span className="sr-only">Sesiones activas</span>
            </Button>
            {user.banned ? (
                <Button
                    variant="ghost"
                    size="icon-sm"
                    title="Reactivar"
                    disabled={unban.isPending}
                    onClick={() => unban.mutate(user.id)}
                >
                    <Unlock />
                    <span className="sr-only">Reactivar</span>
                </Button>
            ) : (
                <Button
                    variant="ghost"
                    size="icon-sm"
                    title="Desactivar"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setBanTarget(user)}
                >
                    <Lock />
                    <span className="sr-only">Desactivar</span>
                </Button>
            )}
        </>
    );

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Usuarios' }]}>
            <div>
                <h1 className="text-2xl font-semibold text-foreground">Usuarios</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    Desactivar un usuario bloquea su acceso en todas las organizaciones a las que pertenece.
                </p>
            </div>

            <ResponsiveDialog open={!!banTarget} onOpenChange={(open) => !open && setBanTarget(null)}>
                <ResponsiveDialogContent className="sm:max-w-md">
                    {banTarget && <BanUserForm user={banTarget} onDone={() => setBanTarget(null)} />}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!sessionsTarget} onOpenChange={(open) => !open && setSessionsTarget(null)}>
                <ResponsiveDialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
                    {sessionsTarget && <UserSessionsDialog user={sessionsTarget} />}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar los usuarios.'}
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

            {!isPending && !error && users.length === 0 && (
                <p className="py-8 text-center text-sm text-muted-foreground">No hay usuarios.</p>
            )}

            {!!users.length && (
                <RecordCardList>
                    {users.map((user) => (
                        <RecordCard
                            key={user.id}
                            title={user.name}
                            subtitle={user.email}
                            fields={[
                                { label: 'Organización', value: orgNamesFor(user.id) },
                                { label: 'Estado', value: renderUserStatus(user) },
                            ]}
                            actions={renderUserActions(user)}
                        />
                    ))}
                </RecordCardList>
            )}

            {!!users.length && (
                <DesktopOnly className="rounded-lg border border-border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Nombre</TableHead>
                                <TableHead>Correo</TableHead>
                                <TableHead>Organización</TableHead>
                                <TableHead>Estado</TableHead>
                                <TableHead className="text-right">Acciones</TableHead>
                            </TableRow>
                        </TableHeader>
                        <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                            {users.map((user) => (
                                <MotionTableRow variants={rowFade} key={user.id}>
                                    <TableCell>{user.name}</TableCell>
                                    <TableCell className="text-muted-foreground">{user.email}</TableCell>
                                    <TableCell className="text-muted-foreground">{orgNamesFor(user.id)}</TableCell>
                                    <TableCell>{renderUserStatus(user)}</TableCell>
                                    <TableCell className="text-right">{renderUserActions(user)}</TableCell>
                                </MotionTableRow>
                            ))}
                        </MotionTableBody>
                    </Table>
                </DesktopOnly>
            )}
        </AppLayout>
    );
}
