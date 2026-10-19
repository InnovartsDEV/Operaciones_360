import { useState, type FormEvent } from 'react';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'react-qr-code';
import { motion } from 'motion/react';
import {
    AlertCircle,
    Check,
    Copy,
    KeyRound,
    Monitor,
    ShieldCheck,
    Smartphone,
    Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { authClient } from '../lib/auth-client';
import { useAuthBranding } from '../lib/auth-branding';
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
import { DesktopOnly, RecordCard, RecordCardList } from '../components/record-card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/tabs';
import { fadeUp } from '../lib/motion';
import { RowActions } from '../components/row-actions';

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

function SectionLoading() {
    return (
        <div className="flex flex-col gap-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
        </div>
    );
}

function ChangePasswordCard() {
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [revokeOtherSessions, setRevokeOtherSessions] = useState(false);
    const { passwordMinLength } = useAuthBranding();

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
                <CardTitle className="flex items-center gap-2">
                    <span className="flex size-7 items-center justify-center rounded-lg bg-muted">
                        <KeyRound className="size-4" />
                    </span>
                    Cambiar contraseña
                </CardTitle>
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
                            minLength={passwordMinLength}
                            required
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                        />
                        <p className="text-xs text-muted-foreground">Mínimo {passwordMinLength} caracteres.</p>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="confirm-password">Confirmar nueva contraseña</Label>
                        <Input
                            id="confirm-password"
                            type="password"
                            autoComplete="new-password"
                            minLength={passwordMinLength}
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
                    <div className="flex justify-end">
                        <Button type="submit" disabled={changePassword.isPending}>
                            {changePassword.isPending ? 'Guardando…' : 'Cambiar contraseña'}
                        </Button>
                    </div>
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

type DeviceInfo = { label: string; os: string; mobile: boolean };

function describeDevice(userAgent: string | null | undefined): DeviceInfo {
    if (!userAgent) return { label: 'Navegador desconocido', os: '—', mobile: false };
    const ua = userAgent;
    const mobile = /Mobi|iPhone|iPad|iPod|Android/i.test(ua);

    let label = 'Navegador';
    if (/Edg\//i.test(ua)) label = 'Edge';
    else if (/OPR\/|Opera/i.test(ua)) label = 'Opera';
    else if (/Firefox\//i.test(ua)) label = 'Firefox';
    else if (/Chrome\//i.test(ua) && !/CriOS|Edg|OPR/i.test(ua)) label = 'Chrome';
    else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) label = 'Safari';

    let os = '—';
    if (/Windows/i.test(ua)) os = 'Windows';
    else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
    else if (/Android/i.test(ua)) os = 'Android';
    else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
    else if (/Linux/i.test(ua)) os = 'Linux';

    return { label, os, mobile };
}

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

    const sortedSessions = [...(sessions ?? [])].sort((a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );

    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <span className="flex size-7 items-center justify-center rounded-lg bg-muted">
                        <Monitor className="size-4" />
                    </span>
                    Sesiones activas
                </CardTitle>
                <CardDescription>Dispositivos donde tienes una sesión iniciada.</CardDescription>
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

                {isPending && <SectionLoading />}

                {!isPending && !error && (!sessions || sessions.length === 0) && (
                    <p className="py-4 text-center text-sm text-muted-foreground">Sin sesiones activas.</p>
                )}

                {!isPending && !error && !!sessions?.length && (
                    <RecordCardList>
                        {sortedSessions.map((item) => {
                            const isCurrent = item.token === currentToken;
                            const device = describeDevice(item.userAgent);
                            const DeviceIcon = device.mobile ? Smartphone : Monitor;
                            return (
                                <RecordCard
                                    key={item.token}
                                    title={
                                        <span className="flex items-center gap-2">
                                            <DeviceIcon className="size-4 text-muted-foreground" />
                                            {device.label}
                                        </span>
                                    }
                                    subtitle={device.os}
                                    badge={
                                        isCurrent ? (
                                            <Badge variant="outline">
                                                <KeyRound /> Esta sesión
                                            </Badge>
                                        ) : undefined
                                    }
                                    fields={[
                                        { label: 'IP', value: <span className="font-mono text-xs">{item.ipAddress ?? '—'}</span> },
                                        { label: 'Última actividad', value: new Date(item.updatedAt).toLocaleString('es-CO') },
                                    ]}
                                    actions={
                                        !isCurrent ? (
                                            <RowActions
                                                label="Acciones de la sesión"
                                                items={[
                                                    {
                                                        label: 'Cerrar sesión',
                                                        icon: Trash2,
                                                        destructive: true,
                                                        disabled: revoke.isPending,
                                                        onSelect: () => revoke.mutate(item.token),
                                                    },
                                                ]}
                                            />
                                        ) : undefined
                                    }
                                />
                            );
                        })}
                    </RecordCardList>
                )}

                {!isPending && !error && !!sessions?.length && (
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
                                {sortedSessions.map((item) => {
                                    const isCurrent = item.token === currentToken;
                                    const device = describeDevice(item.userAgent);
                                    const DeviceIcon = device.mobile ? Smartphone : Monitor;
                                    return (
                                        <TableRow key={item.token}>
                                            <TableCell>
                                                {!isCurrent && (
                                                    <RowActions
                                                        label="Acciones de la sesión"
                                                        items={[
                                                            {
                                                                label: 'Cerrar sesión',
                                                                icon: Trash2,
                                                                destructive: true,
                                                                disabled: revoke.isPending,
                                                                onSelect: () => revoke.mutate(item.token),
                                                            },
                                                        ]}
                                                    />
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center gap-3">
                                                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                                                        <DeviceIcon className="size-4" />
                                                    </span>
                                                    <div className="flex flex-col">
                                                        <span className="flex items-center gap-2 text-sm text-foreground">
                                                            {device.label}
                                                            {isCurrent && (
                                                                <Badge variant="outline">
                                                                    <KeyRound /> Esta sesión
                                                                </Badge>
                                                            )}
                                                        </span>
                                                        <span className="text-xs text-muted-foreground">
                                                            {device.os}
                                                        </span>
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell className="font-mono text-xs text-muted-foreground">
                                                {item.ipAddress ?? '—'}
                                            </TableCell>
                                            <TableCell className="text-muted-foreground">
                                                {new Date(item.updatedAt).toLocaleString('es-CO')}
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </DesktopOnly>
                )}

                {!isPending && !error && !!sessions && sessions.length > 1 && (
                    <div className="flex justify-end">
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={revokeOthers.isPending}
                            onClick={() => revokeOthers.mutate()}
                        >
                            {revokeOthers.isPending ? 'Cerrando…' : 'Cerrar todas las demás sesiones'}
                        </Button>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

function TwoFactorCard() {
    const queryClient = useQueryClient();
    const { data: session } = useQuery(sessionQueryOptions());
    const twoFactorEnabled = Boolean(session?.user.twoFactorEnabled);

    const [password, setPassword] = useState('');
    const [enroll, setEnroll] = useState<EnrollState | null>(null);
    const [confirmCode, setConfirmCode] = useState('');
    const [copied, setCopied] = useState(false);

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

    async function copyBackupCodes() {
        if (!enroll) return;
        try {
            await navigator.clipboard.writeText(enroll.backupCodes.join('\n'));
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            toast.error('No se pudieron copiar los códigos.');
        }
    }

    const error =
        (enable.error as { message?: string } | null) ??
        (confirmEnroll.error as { message?: string } | null) ??
        (disable.error as { message?: string } | null);
    const loading = enable.isPending || confirmEnroll.isPending || disable.isPending;

    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <span className="flex size-7 items-center justify-center rounded-lg bg-muted">
                        <ShieldCheck className="size-4" />
                    </span>
                    Verificación en dos pasos
                </CardTitle>
                <CardDescription>Protege tu cuenta con un segundo factor de autenticación.</CardDescription>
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
                    <>
                        <p className="text-sm text-muted-foreground">
                            Cuando la actives, además de tu contraseña necesitarás un código generado por
                            una aplicación de autenticación (como Google Authenticator o Authy).
                        </p>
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
                            <div className="flex justify-end">
                                <Button type="submit" disabled={loading}>
                                    {enable.isPending ? 'Activando…' : 'Activar 2FA'}
                                </Button>
                            </div>
                        </form>
                    </>
                )}

                {enroll && (
                    <div className="flex flex-col gap-6">
                        <div>
                            <h3 className="mb-1 text-sm font-semibold text-foreground">
                                1. Escanea el código QR
                            </h3>
                            <p className="mb-3 text-sm text-muted-foreground">
                                Ábrelo con tu aplicación de autenticación.
                            </p>
                            <div className="flex w-fit justify-center rounded-lg border border-border bg-card p-4">
                                <QRCode value={enroll.totpURI} size={180} />
                            </div>
                        </div>

                        <div>
                            <div className="mb-1 flex items-center justify-between">
                                <h3 className="text-sm font-semibold text-foreground">
                                    2. Guarda tus códigos de respaldo
                                </h3>
                                <Button variant="ghost" size="sm" onClick={copyBackupCodes}>
                                    {copied ? <Check className="text-primary" /> : <Copy />}
                                    {copied ? 'Copiados' : 'Copiar'}
                                </Button>
                            </div>
                            <p className="mb-3 text-sm text-muted-foreground">
                                Guarda estos códigos en un lugar seguro. Cada uno solo funciona una vez.
                            </p>
                            <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-border bg-muted/50 p-3 font-mono text-xs text-foreground">
                                {enroll.backupCodes.map((backupCode) => (
                                    <span key={backupCode} className="flex items-center gap-2">
                                        <span className="text-muted-foreground">•</span>
                                        {backupCode}
                                    </span>
                                ))}
                            </div>
                        </div>

                        <Separator />

                        <form onSubmit={handleConfirm} className="flex flex-col gap-4">
                            <div className="grid gap-2">
                                <Label htmlFor="confirm-code">3. Confirma con un código de tu app</Label>
                                <Input
                                    id="confirm-code"
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={6}
                                    placeholder="000000"
                                    required
                                    value={confirmCode}
                                    onChange={(e) => setConfirmCode(e.target.value)}
                                />
                            </div>
                            <div className="flex justify-end">
                                <Button type="submit" disabled={loading}>
                                    {confirmEnroll.isPending ? 'Confirmando…' : 'Confirmar y activar'}
                                </Button>
                            </div>
                        </form>
                    </div>
                )}

                {twoFactorEnabled && (
                    <form onSubmit={handleDisable} className="flex flex-col gap-4">
                        <div className="grid gap-2">
                            <Label htmlFor="disable-password">Confirma tu contraseña para desactivar</Label>
                            <Input
                                id="disable-password"
                                type="password"
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                        </div>
                        <div className="flex justify-end">
                            <Button type="submit" variant="destructive" disabled={loading}>
                                {disable.isPending ? 'Desactivando…' : 'Desactivar 2FA'}
                            </Button>
                        </div>
                    </form>
                )}
            </CardContent>
        </Card>
    );
}

function SecurityPage() {
    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Seguridad' }]}>
            <div className="flex flex-col gap-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <h1 className="text-2xl font-semibold text-foreground">Seguridad</h1>
                </div>

                <div className="w-full max-w-2xl">
                    <Tabs defaultValue="password">
                        <TabsList variant="line">
                            <TabsTrigger value="password">Contraseña</TabsTrigger>
                            <TabsTrigger value="sessions">Sesiones activas</TabsTrigger>
                            <TabsTrigger value="2fa">Verificación en dos pasos</TabsTrigger>
                        </TabsList>

                        <motion.div
                            variants={fadeUp}
                            initial="hidden"
                            animate="visible"
                            className="flex flex-col gap-4 pt-4"
                        >
                            <TabsContent value="password">
                                <ChangePasswordCard />
                            </TabsContent>
                            <TabsContent value="sessions">
                                <SessionsCard />
                            </TabsContent>
                            <TabsContent value="2fa">
                                <TwoFactorCard />
                            </TabsContent>
                        </motion.div>
                    </Tabs>
                </div>
            </div>
        </AppLayout>
    );
}