import { createFileRoute } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertCircle, MailCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { authClient } from '../lib/auth-client';
import { safeRedirect } from '../lib/safe-redirect';
import { fadeUp } from '../lib/motion';
import { AuthLayout } from '../components/AuthLayout';
import { Button } from '../components/ui/button';
import { Alert, AlertDescription } from '../components/ui/alert';

type VerifyEmailSearch = {
    email?: string;
    redirect?: string;
};

export const Route = createFileRoute('/verify-email')({
    validateSearch: (search: Record<string, unknown>): VerifyEmailSearch => ({
        email: typeof search.email === 'string' ? search.email : undefined,
        redirect: safeRedirect(search.redirect),
    }),
    component: VerifyEmailPage,
});

function VerifyEmailPage() {
    const { email, redirect } = Route.useSearch();

    const resend = useMutation({
        mutationFn: async () => {
            if (!email) return;
            const { error } = await authClient.sendVerificationEmail({
                email,
                callbackURL: redirect
                    ? `${window.location.origin}${redirect}`
                    : `${window.location.origin}/login`,
            });
            if (error) throw error;
        },
        onSuccess: () => toast.success('Correo reenviado.'),
    });

    const error = resend.error as { message?: string } | null;

    return (
        <AuthLayout>
            <motion.div variants={fadeUp} className="flex flex-col items-center gap-2 text-center">
                <MailCheck className="size-8 text-primary" aria-hidden="true" />
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Revisa tu correo</h1>
                <p className="text-sm text-muted-foreground">
                    {email
                        ? `Te enviamos un enlace de verificación a ${email}.`
                        : 'Te enviamos un enlace de verificación a tu correo.'}
                </p>
            </motion.div>

            {error && (
                <motion.div variants={fadeUp}>
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>{error.message ?? 'No se pudo reenviar el correo.'}</AlertDescription>
                    </Alert>
                </motion.div>
            )}

            {email && (
                <motion.div variants={fadeUp}>
                    <Button
                        variant="outline"
                        className="w-full"
                        onClick={() => resend.mutate()}
                        disabled={resend.isPending}
                    >
                        {resend.isPending ? 'Enviando…' : 'Reenviar correo'}
                    </Button>
                </motion.div>
            )}
        </AuthLayout>
    );
}
