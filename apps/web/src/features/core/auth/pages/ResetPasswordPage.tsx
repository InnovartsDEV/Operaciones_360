import { useState, type FormEvent } from 'react';
import { Link, getRouteApi } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { motion } from 'motion/react';
import { authClient } from '../../../../lib/auth-client';
import { useAuthBranding } from '../../../../lib/auth-branding';
import { isPasswordValid } from '@repo/shared';
import { PasswordRequirements } from '../../../../components/PasswordRequirements';
import { fadeUp } from '../../../../lib/motion';
import { AuthLayout } from '../../../../components/AuthLayout';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Button } from '../../../../components/ui/button';
import { Alert, AlertDescription } from '../../../../components/ui/alert';

const routeApi = getRouteApi('/reset-password');

export type ResetPasswordSearch = {
    token?: string;
    error?: string;
};



export function ResetPasswordPage() {
    const { token, error: searchError } = routeApi.useSearch();
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [done, setDone] = useState(false);
    const { passwordMinLength } = useAuthBranding();

    const reset = useMutation({
        mutationFn: async () => {
            if (!token) throw new Error('El enlace no es válido o ya expiró.');
            if (!isPasswordValid(password, passwordMinLength)) throw new Error('La contraseña no cumple los requisitos.');
            if (password !== confirm) throw new Error('Las contraseñas no coinciden.');
            const { error } = await authClient.resetPassword({ newPassword: password, token });
            if (error) throw error;
        },
        onSuccess: () => setDone(true),
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        reset.reset();
        reset.mutate();
    }

    const error = reset.error as { message?: string } | null;

    if (done) {
        return (
            <AuthLayout>
                <motion.div variants={fadeUp} className="flex flex-col items-center gap-2 text-center">
                    <CheckCircle2 className="size-8 text-primary" aria-hidden="true" />
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">Contraseña actualizada</h1>
                    <p className="text-sm text-muted-foreground">Ya puedes iniciar sesión con tu nueva contraseña.</p>
                </motion.div>
                <motion.p variants={fadeUp} className="text-center text-sm text-muted-foreground">
                    <Link to="/login" className="text-primary hover:underline">
                        Iniciar sesión
                    </Link>
                </motion.p>
            </AuthLayout>
        );
    }

    return (
        <AuthLayout>
            <motion.div variants={fadeUp} className="flex flex-col gap-1.5">
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Nueva contraseña</h1>
                <p className="text-sm text-muted-foreground">Elige una nueva contraseña para tu cuenta.</p>
            </motion.div>

            {(!token || searchError) && (
                <motion.div variants={fadeUp}>
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            El enlace no es válido o ya expiró. Solicita uno nuevo.
                        </AlertDescription>
                    </Alert>
                </motion.div>
            )}

            {error && (
                <motion.div variants={fadeUp}>
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>{error.message ?? 'No se pudo restablecer la contraseña.'}</AlertDescription>
                    </Alert>
                </motion.div>
            )}

            <motion.form variants={fadeUp} onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="grid gap-2">
                    <Label htmlFor="password">Nueva contraseña</Label>
                    <div className="relative">
                        <Input
                            id="password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            minLength={passwordMinLength}
                            required
                            disabled={!token}
                            className="pr-10"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                        />
                        <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                            className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                        >
                            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                        </button>
                    </div>
                    <PasswordRequirements password={password} />
                </div>

                <div className="grid gap-2">
                    <Label htmlFor="confirm">Confirmar contraseña</Label>
                    <Input
                        id="confirm"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        minLength={passwordMinLength}
                        required
                        disabled={!token}
                        value={confirm}
                        onChange={(e) => setConfirm(e.target.value)}
                    />
                </div>

                <Button type="submit" size="lg" className="w-full" disabled={!token || reset.isPending}>
                    {reset.isPending ? 'Guardando…' : 'Guardar contraseña'}
                </Button>
            </motion.form>

            <motion.p variants={fadeUp} className="text-center text-sm text-muted-foreground">
                <Link to="/login" className="text-primary hover:underline">
                    Volver a iniciar sesión
                </Link>
            </motion.p>
        </AuthLayout>
    );
}
