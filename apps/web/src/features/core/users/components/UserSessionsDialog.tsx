import { formatDateTime } from '@/lib/date-time';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { User } from '@repo/shared';
import { AlertCircle, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { Button } from '../../../../components/ui/button';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Table, TableHeader, TableRow, TableHead, TableCell, TableBody } from '../../../../components/ui/table';
import { DesktopOnly, RecordCard, RecordCardList } from '../../../../components/record-card';
import { RowActions } from '../../../../components/row-actions';

type AdminSession = {
    token: string;
    ipAddress: string | null;
    userAgent: string | null;
    updatedAt: string;
};

function sessionsQueryKey(userId: string) {
    return ['admin-user-sessions', userId] as const;
}

export function UserSessionsDialog({ user }: { user: User }) {
    const queryClient = useQueryClient();
    const {
        data: sessions,
        isPending,
        error,
    } = useQuery({
        queryKey: sessionsQueryKey(user.id),
        queryFn: () => apiClient.get<AdminSession[]>(`/api/admin/users/${user.id}/sessions`),
    });

    const revoke = useMutation({
        mutationFn: (token: string) =>
            apiClient.post(`/api/admin/users/${user.id}/sessions/${token}/revoke`),
        onSuccess: async () => {
            toast.success('Sesión revocada.');
            await queryClient.invalidateQueries({ queryKey: sessionsQueryKey(user.id) });
        },
        onError: (mutationError) => {
            toast.error((mutationError as ApiError).message ?? 'No se pudo revocar la sesión.');
        },
    });

    const revokeAll = useMutation({
        mutationFn: () => apiClient.post(`/api/admin/users/${user.id}/sessions/revoke-all`),
        onSuccess: async () => {
            toast.success('Todas las sesiones fueron revocadas.');
            await queryClient.invalidateQueries({ queryKey: sessionsQueryKey(user.id) });
        },
        onError: (mutationError) => {
            toast.error((mutationError as ApiError).message ?? 'No se pudieron revocar las sesiones.');
        },
    });

    return (
        <>
            <DialogHeader>
                <DialogTitle>Sesiones activas</DialogTitle>
                <DialogDescription>
                    {user.name} ({user.email})
                </DialogDescription>
            </DialogHeader>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar las sesiones.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <div className="flex flex-col gap-2">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                </div>
            )}

            {!isPending && !error && (!sessions || sessions.length === 0) && (
                <p className="py-4 text-center text-sm text-muted-foreground">Sin sesiones activas.</p>
            )}

            {!!sessions?.length && (
                <RecordCardList>
                    {sessions.map((session) => (
                        <RecordCard
                            key={session.token}
                            title={<span className="text-xs break-all">{session.userAgent ?? '—'}</span>}
                            fields={[
                                { label: 'IP', value: session.ipAddress ?? '—' },
                                { label: 'Última actividad', value: formatDateTime(session.updatedAt) },
                            ]}
                            actions={
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-destructive hover:text-destructive"
                                    disabled={revoke.isPending}
                                    onClick={() => revoke.mutate(session.token)}
                                >
                                    <Trash2 />
                                    Revocar sesión
                                </Button>
                            }
                        />
                    ))}
                </RecordCardList>
            )}

            {!!sessions?.length && (
                <DesktopOnly className="rounded-lg border border-border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Acciones</TableHead>
                                <TableHead>Dispositivo</TableHead>
                                <TableHead>IP</TableHead>
                                <TableHead>Última actividad</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sessions.map((session) => (
                                <TableRow key={session.token}>
                                    <TableCell>
                                        <RowActions
                                            label="Acciones de la sesión"
                                            items={[
                                                {
                                                    label: 'Revocar sesión',
                                                    icon: Trash2,
                                                    destructive: true,
                                                    disabled: revoke.isPending,
                                                    onSelect: () => revoke.mutate(session.token),
                                                },
                                            ]}
                                        />
                                    </TableCell>
                                    <TableCell className="max-w-48 truncate text-xs">
                                        {session.userAgent ?? '—'}
                                    </TableCell>
                                    <TableCell className="text-muted-foreground">
                                        {session.ipAddress ?? '—'}
                                    </TableCell>
                                    <TableCell className="text-muted-foreground">
                                        {formatDateTime(session.updatedAt)}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </DesktopOnly>
            )}

            {!!sessions?.length && (
                <div className="flex justify-end">
                    <Button
                        variant="destructive"
                        size="sm"
                        disabled={revokeAll.isPending}
                        onClick={() => revokeAll.mutate()}
                    >
                        Revocar todas las sesiones
                    </Button>
                </div>
            )}
        </>
    );
}
