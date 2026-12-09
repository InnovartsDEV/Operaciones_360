import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { authClient } from '../../../../lib/auth-client';
import { sessionQueryKey, sessionQueryOptions } from '../../../../lib/session';
import { externalHomePath } from '../../../../lib/roles';
import { resetUserScopedCache, resolvePostLoginPath } from '../../../../lib/organization';
import { fadeUp } from '../../../../lib/motion';
import { AuthLayout } from '../../../../components/AuthLayout';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Button } from '../../../../components/ui/button';
import { Alert, AlertDescription } from '../../../../components/ui/alert';

export function VerifyTwoFactorPage() {
    const queryClient = useQueryClient();
    const [code, setCode] = useState('');
    const [useBackupCode, setUseBackupCode] = useState(false);

    const verify = useMutation({
        mutationFn: async () => {
            const { error } = useBackupCode
                ? await authClient.twoFactor.verifyBackupCode({ code })
                : await authClient.twoFactor.verifyTotp({ code, trustDevice: true });
            if (error) throw error;
        },
        onSuccess: async () => {
            await resetUserScopedCache(queryClient);
            await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
            const session = await queryClient.ensureQueryData(sessionQueryOptions());
            const destination =
                externalHomePath(session?.user.role) ?? (await resolvePostLoginPath(queryClient));
            window.location.assign(destination);
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        verify.reset();
        verify.mutate();
    }

    const error = verify.error as { message?: string } | null;

    return (
        <AuthLayout>
            <motion.div variants={fadeUp} className="flex flex-col gap-1.5">
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Verificación en dos pasos</h1>
                <p className="text-sm text-muted-foreground">
                    {useBackupCode
                        ? 'Ingresa uno de tus códigos de respaldo.'
                        : 'Ingresa el código de 6 dígitos de tu app autenticadora.'}
                </p>
            </motion.div>

            {error && (
                <motion.div variants={fadeUp}>
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>{error.message ?? 'Código inválido.'}</AlertDescription>
                    </Alert>
                </motion.div>
            )}

            <motion.form variants={fadeUp} onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="grid gap-2">
                    <Label htmlFor="code">Código</Label>
                    <Input
                        id="code"
                        type="text"
                        inputMode={useBackupCode ? 'text' : 'numeric'}
                        autoComplete="one-time-code"
                        maxLength={useBackupCode ? 16 : 6}
                        required
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                    />
                </div>

                <Button type="submit" size="lg" className="w-full" disabled={verify.isPending}>
                    {verify.isPending ? 'Verificando…' : 'Verificar'}
                </Button>

                <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                        setUseBackupCode((v) => !v);
                        setCode('');
                        verify.reset();
                    }}
                >
                    {useBackupCode ? 'Usar código de la app' : 'Usar código de respaldo'}
                </Button>
            </motion.form>
        </AuthLayout>
    );
}
