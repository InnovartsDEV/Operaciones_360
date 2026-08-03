import { useState, type FormEvent } from 'react';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'react-qr-code';
import { AlertCircle, KeyRound, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { authClient } from '../lib/auth-client';
import { sessionQueryKey, sessionQueryOptions } from '../lib/session';
import { AppLayout } from '../components/AppLayout';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Badge } from '../components/ui/badge';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardAction } from '../components/ui/card';
import { Separator } from '../components/ui/separator';
import { Skeleton } from '../components/ui/skeleton';
import { Table, TableHeader, TableRow, TableHead, TableCell, TableBody } from '../components/ui/table';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/tabs';

export const Route = createFileRoute('/settings/security')({
    beforeLoad: async ({ context }) => {
        const session = await context.queryClient.ensureQueryData(sessionQueryOptions());
        if (!session) {
            throw redirect({ to: '/login' });
        }
    },
    component: SecurityPage,
});

type EnrollState = {
    totpURI: string;
    backupCodes: string[];
};

function ChangePasswordCard() {
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [revokeOtherSessions, setRevokeOtherSessions] = useState(false);

    const changePassword = useMutation({
        mutationFn: async () => {
            if (newPassword !== confirmPassword) {
                throw new Error('Las contraseñas no coinciden.');
            }
            const { error } = await authClient.changePassword({
                currentPassword,
                newPassword,
                revokeOtherSessions,
            });
            if (error) throw error;
        },
        onSuccess: () => {
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
            toast.success('Contraseña actualizada.');
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        changePassword.mutate();
    }

    const error = changePassword.error as { message?: string } | null;

    return (
        <Card>
            <CardHeader>
                <CardTitle>Cambiar contraseña</CardTitle>
                <CardDescription>Actualiza la contraseña de tu cuenta.</CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                    {error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>{error.message ?? 'No se pudo cambiar la contraseña.'}</AlertDescription>
                        </Alert>
                    )}
                    <div className="grid gap-2">
                        <Label htmlFor="current-password">Contraseña actual</Label>
                        <Input
                            id="current-password"
                            type="password"
                            autoComplete="current-password"
                            required
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="new-password">Nueva contraseña</Label>
                        <Input
                            id="new-password"
                            type="password"
                            autoComplete="new-password"
                            required
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="confirm-password">Confirmar nueva contraseña</Label>
                        <Input
                            id="confirm-password"
                            type="password"
                            autoComplete="new-password"
                            required
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        <Checkbox
                            id="revoke-other-sessions"
                            checked={revokeOtherSessions}
                            onCheckedChange={(checked) => setRevokeOtherSessions(checked === true)}
                        />
                        <Label htmlFor="revoke-other-sessions" className="font-normal">
                            Cerrar sesión en otros dispositivos
                        </Label>
                    </div>
                    <Button type="submit" disabled={changePassword.isPending}>
                        {changePassword.isPending ? 'Guardando…' : 'Cambiar contraseña'}
                    </Button>
                </form>
            </CardContent>
        </Card>
    );
}

type ClientSession = {
    token: string;
    ipAddress?: string | null;
    userAgent?: string | null;
    updatedAt: string | Date;
};

function SessionsCard() {
    const queryClient = useQueryClient();
    const { data: session } = useQuery(sessionQueryOptions());
    const currentToken = session?.session.token;

    const {
        data: sessions,
        isPending,
        error,
    } = useQuery({
        queryKey: ['sessions'],
        queryFn: async () => {
            const { data, error } = await authClient.listSessions();
            if (error) throw error;
            return data as unknown as ClientSession[];
        },
    });

    const revoke = useMutation({
        mutationFn: async (token: string) => {
            const { error } = await authClient.revokeSession({ token });
            if (error) throw error;
        },
        onSuccess: async () => {
            toast.success('Sesión cerrada.');
            await queryClient.invalidateQueries({ queryKey: ['sessions'] });
        },
        onError: (mutationError) => {
            toast.error((mutationError as { message?: string }).message ?? 'No se pudo cerrar la sesión.');
        },
    });

    const revokeOthers = useMutation({
        mutationFn: async () => {
            const { error } = await authClient.revokeOtherSessions();
            if (error) throw error;
        },
        onSuccess: async () => {
            toast.success('Otras sesiones cerradas.');
            await queryClient.invalidateQueries({ queryKey: ['sessions'] });
        },
        onError: (mutationError) => {
            toast.error((mutationError as { message?: string }).message ?? 'No se pudieron cerrar las sesiones.');
        },
    });

    return (
        <Card>
            <CardHeader>
                <CardTitle>Sesiones activas</CardTitle>
                <CardDescription>Dispositivos donde tenés una sesión iniciada.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
                {error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(error as { message?: string }).message ?? 'No se pudieron cargar las sesiones.'}
                        </AlertDescription>
                    </Alert>
                )}

                {isPending && (
                    <div className="flex flex-col gap-2">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                    </div>
                )}

                {!isPending && !error && (
                    <div className="rounded-lg border border-border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Dispositivo</TableHead>
                                    <TableHead>Última actividad</TableHead>
                                    <TableHead className="text-right">Acciones</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {sessions?.map((item) => {
                                    const isCurrent = item.token === currentToken;
                                    return (
                                        <TableRow key={item.token}>
                                            <TableCell className="max-w-56 truncate text-xs">
                                                {item.userAgent ?? '—'}
                                                {item.ipAddress ? ` · ${item.ipAddress}` : ''}
                                            </TableCell>
                                            <TableCell className="text-muted-foreground">
                                                {new Date(item.updatedAt).toLocaleString()}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                {isCurrent ? (
                                                    <Badge variant="outline">
                                                        <KeyRound /> Esta sesión
                                                    </Badge>
                                                ) : (
                                                    <Button
                                                        variant="ghost"
                                                        size="icon-sm"
                                                        className="text-destructive hover:text-destructive"
                                                        disabled={revoke.isPending}
                                                        onClick={() => revoke.mutate(item.token)}
                                                    >
                                                        <Trash2 />
                                                        <span className="sr-only">Cerrar sesión</span>
                                                    </Button>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </div>
                )}

                {!!sessions && sessions.length > 1 && (
                    <div className="flex justify-end">
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={revokeOthers.isPending}
                            onClick={() => revokeOthers.mutate()}
                        >
                            Cerrar todas las demás sesiones
                        </Button>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

function SecurityPage() {
    const queryClient = useQueryClient();
    const { data: session } = useQuery(sessionQueryOptions());
    const twoFactorEnabled = Boolean(session?.user.twoFactorEnabled);

    const [password, setPassword] = useState('');
    const [enroll, setEnroll] = useState<EnrollState | null>(null);
    const [confirmCode, setConfirmCode] = useState('');

    const enable = useMutation({
        mutationFn: async () => {
            const { data, error } = await authClient.twoFactor.enable({ password });
            if (error) throw error;
            return data;
        },
        onSuccess: (data) => {
            setEnroll({ totpURI: data.totpURI, backupCodes: data.backupCodes });
            setPassword('');
        },
    });

    const confirmEnroll = useMutation({
        mutationFn: async () => {
            const { error } = await authClient.twoFactor.verifyTotp({ code: confirmCode });
            if (error) throw error;
        },
        onSuccess: async () => {
            setEnroll(null);
            setConfirmCode('');
            toast.success('Verificación en dos pasos activada.');
            await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
        },
    });

    const disable = useMutation({
        mutationFn: async () => {
            const { error } = await authClient.twoFactor.disable({ password });
            if (error) throw error;
        },
        onSuccess: async () => {
            setPassword('');
            toast.success('Verificación en dos pasos desactivada.');
            await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
        },
    });

    function handleEnable(e: FormEvent) {
        e.preventDefault();
        enable.mutate();
    }

    function handleConfirm(e: FormEvent) {
        e.preventDefault();
        confirmEnroll.mutate();
    }

    function handleDisable(e: FormEvent) {
        e.preventDefault();
        disable.mutate();
    }

    const error =
        (enable.error as { message?: string } | null) ??
        (confirmEnroll.error as { message?: string } | null) ??
        (disable.error as { message?: string } | null);
    const loading = enable.isPending || confirmEnroll.isPending || disable.isPending;

    return (
        <AppLayout breadcrumbs={[{ label: 'Seguridad' }]}>
            <div className="mx-auto w-full max-w-2xl">
                <Tabs defaultValue="password">
                    <TabsList variant={"line"}>
                        <TabsTrigger value="password">Contraseña</TabsTrigger>
                        <TabsTrigger value="sessions">Sesiones activas</TabsTrigger>
                        <TabsTrigger value="2fa">Verificación en dos pasos</TabsTrigger>
                    </TabsList>

                    <TabsContent value="password">
                        <ChangePasswordCard />
                    </TabsContent>

                    <TabsContent value="sessions">
                        <SessionsCard />
                    </TabsContent>

                    <TabsContent value="2fa">
                        <Card>
                            <CardHeader>
                                <CardTitle>Verificación en dos pasos</CardTitle>
                                <CardDescription>
                                    Protege tu cuenta con un segundo factor de autenticación.
                                </CardDescription>
                                <CardAction>
                                    <Badge variant={twoFactorEnabled ? 'default' : 'outline'}>
                                        {twoFactorEnabled ? (
                                            <>
                                                <ShieldCheck /> Activada
                                            </>
                                        ) : (
                                            'Desactivada'
                                        )}
                                    </Badge>
                                </CardAction>
                            </CardHeader>

                            <CardContent className="flex flex-col gap-4">
                                {error && (
                                    <Alert variant="destructive">
                                        <AlertCircle />
                                        <AlertDescription>{error.message ?? 'Ocurrió un error.'}</AlertDescription>
                                    </Alert>
                                )}

                                {!twoFactorEnabled && !enroll && (
                                    <form onSubmit={handleEnable} className="flex flex-col gap-4">
                                        <div className="grid gap-2">
                                            <Label htmlFor="enroll-password">Confirma tu contraseña</Label>
                                            <Input
                                                id="enroll-password"
                                                type="password"
                                                required
                                                value={password}
                                                onChange={(e) => setPassword(e.target.value)}
                                            />
                                        </div>
                                        <Button type="submit" disabled={loading}>
                                            {enable.isPending ? 'Activando…' : 'Activar 2FA'}
                                        </Button>
                                    </form>
                                )}

                                {enroll && (
                                    <div className="flex flex-col gap-4">
                                        <div className="flex justify-center rounded-lg border border-border bg-card p-4">
                                            <QRCode value={enroll.totpURI} size={180} />
                                        </div>

                                        <div>
                                            <p className="mb-2 text-sm text-muted-foreground">
                                                Guarda estos códigos de respaldo en un lugar seguro. Cada uno solo
                                                funciona una vez.
                                            </p>
                                            <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-border bg-muted/50 p-3 font-mono text-xs text-foreground">
                                                {enroll.backupCodes.map((backupCode) => (
                                                    <span key={backupCode}>{backupCode}</span>
                                                ))}
                                            </div>
                                        </div>

                                        <Separator />

                                        <form onSubmit={handleConfirm} className="flex flex-col gap-4">
                                            <div className="grid gap-2">
                                                <Label htmlFor="confirm-code">
                                                    Confirma con un código de tu app
                                                </Label>
                                                <Input
                                                    id="confirm-code"
                                                    type="text"
                                                    inputMode="numeric"
                                                    maxLength={6}
                                                    required
                                                    value={confirmCode}
                                                    onChange={(e) => setConfirmCode(e.target.value)}
                                                />
                                            </div>
                                            <Button type="submit" disabled={loading}>
                                                {confirmEnroll.isPending ? 'Confirmando…' : 'Confirmar y activar'}
                                            </Button>
                                        </form>
                                    </div>
                                )}

                                {twoFactorEnabled && (
                                    <form onSubmit={handleDisable} className="flex flex-col gap-4">
                                        <div className="grid gap-2">
                                            <Label htmlFor="disable-password">
                                                Confirma tu contraseña para desactivar
                                            </Label>
                                            <Input
                                                id="disable-password"
                                                type="password"
                                                required
                                                value={password}
                                                onChange={(e) => setPassword(e.target.value)}
                                            />
                                        </div>
                                        <Button type="submit" variant="destructive" disabled={loading}>
                                            {disable.isPending ? 'Desactivando…' : 'Desactivar 2FA'}
                                        </Button>
                                    </form>
                                )}
                            </CardContent>
                        </Card>
                    </TabsContent>
                </Tabs>
            </div>
        </AppLayout>
    );
}
