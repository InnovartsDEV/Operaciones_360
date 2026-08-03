import { useState, type FormEvent } from 'react';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'react-qr-code';
import { AlertCircle, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { authClient } from '../lib/auth-client';
import { sessionQueryKey, sessionQueryOptions } from '../lib/session';
import { AppLayout } from '../components/AppLayout';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Button } from '../components/ui/button';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Badge } from '../components/ui/badge';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardAction } from '../components/ui/card';
import { Separator } from '../components/ui/separator';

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
            <Card className="mx-auto w-full max-w-lg">
                <CardHeader>
                    <CardTitle>Verificación en dos pasos</CardTitle>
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
                                    Guarda estos códigos de respaldo en un lugar seguro. Cada uno solo funciona una
                                    vez.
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
                                    <Label htmlFor="confirm-code">Confirma con un código de tu app</Label>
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
                                <Label htmlFor="disable-password">Confirma tu contraseña para desactivar</Label>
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
        </AppLayout>
    );
}
