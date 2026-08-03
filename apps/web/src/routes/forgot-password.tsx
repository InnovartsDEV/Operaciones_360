import { useState, type FormEvent } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, MailCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { authClient } from '../lib/auth-client';
import { fadeUp } from '../lib/motion';
import { AuthLayout } from '../components/AuthLayout';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Button } from '../components/ui/button';
import { Alert, AlertDescription } from '../components/ui/alert';

export const Route = createFileRoute('/forgot-password')({
    component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
    const [email, setEmail] = useState('');
    const [sent, setSent] = useState(false);

    const requestReset = useMutation({
        mutationFn: async () => {
            const { error } = await authClient.requestPasswordReset({
                email,
                redirectTo: `${window.location.origin}/reset-password`,
            });
            if (error) throw error;
        },
        onSuccess: () => setSent(true),
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        requestReset.reset();
        requestReset.mutate();
    }

    const error = requestReset.error as { message?: string } | null;

    return (
        <AuthLayout>
            {sent ? (
                <>
                    <motion.div variants={fadeUp} className="flex flex-col items-center gap-2 text-center">
                        <MailCheck className="size-8 text-primary" aria-hidden="true" />
                        <h1 className="text-2xl font-bold tracking-tight text-foreground">Revisa tu correo</h1>
                        <p className="text-sm text-muted-foreground">
                            Si existe una cuenta con {email}, te enviamos un enlace para restablecer tu contraseña.
                        </p>
                    </motion.div>
                    <motion.p variants={fadeUp} className="text-center text-sm text-muted-foreground">
                        <Link to="/login" className="text-primary hover:underline">
                            Volver a iniciar sesión
                        </Link>
                    </motion.p>
                </>
            ) : (
                <>
                    <motion.div variants={fadeUp} className="flex flex-col gap-1.5">
                        <h1 className="text-2xl font-bold tracking-tight text-foreground">Recuperar contraseña</h1>
                        <p className="text-sm text-muted-foreground">
                            Ingresa tu correo y te enviaremos un enlace para restablecerla.
                        </p>
                    </motion.div>

                    {error && (
                        <motion.div variants={fadeUp}>
                            <Alert variant="destructive">
                                <AlertCircle />
                                <AlertDescription>{error.message ?? 'No se pudo enviar el correo.'}</AlertDescription>
                            </Alert>
                        </motion.div>
                    )}

                    <motion.form variants={fadeUp} onSubmit={handleSubmit} className="flex flex-col gap-4">
                        <div className="grid gap-2">
                            <Label htmlFor="email">Correo electrónico</Label>
                            <Input
                                id="email"
                                type="email"
                                autoComplete="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                            />
                        </div>

                        <Button type="submit" size="lg" className="w-full" disabled={requestReset.isPending}>
                            {requestReset.isPending ? 'Enviando…' : 'Enviar enlace'}
                        </Button>
                    </motion.form>

                    <motion.p variants={fadeUp} className="text-center text-sm text-muted-foreground">
                        <Link to="/login" className="text-primary hover:underline">
                            Volver a iniciar sesión
                        </Link>
                    </motion.p>
                </>
            )}
        </AuthLayout>
    );
}
