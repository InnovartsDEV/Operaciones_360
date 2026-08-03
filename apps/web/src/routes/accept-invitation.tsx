import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertCircle, CheckCircle2, Mail, UserPlus } from 'lucide-react';
import { motion } from 'motion/react';
import { authClient } from '../lib/auth-client';
import { sessionQueryKey } from '../lib/session';
import { fadeUp } from '../lib/motion';
import { AuthLayout } from '../components/AuthLayout';
import { Button } from '../components/ui/button';
import { Alert, AlertDescription } from '../components/ui/alert';

type AcceptInvitationSearch = {
    id?: string;
};

type AcceptError = { message?: string; status?: number; code?: string };

export const Route = createFileRoute('/accept-invitation')({
    validateSearch: (search: Record<string, unknown>): AcceptInvitationSearch => ({
        id: typeof search.id === 'string' ? search.id : undefined,
    }),
    component: AcceptInvitationPage,
});

function AcceptInvitationPage() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { id } = Route.useSearch();
    const { data: session } = authClient.useSession();
    const isLoggedIn = !!session;
    const isVerified = !!session?.user.emailVerified;

    const resend = useMutation({
        mutationFn: async () => {
            if (!session) return;
            const { error } = await authClient.sendVerificationEmail({
                email: session.user.email,
                callbackURL: `${window.location.origin}/accept-invitation?id=${id ?? ''}`,
            });
            if (error) throw error;
        },
        onSuccess: () => toast.success('Correo de verificación reenviado.'),
    });

    const accept = useMutation({
        mutationFn: async () => {
            if (!id) throw new Error('El enlace de invitación no es válido.');
            const { data, error } = await authClient.organization.acceptInvitation({ invitationId: id });
            if (error) throw error;
            return data;
        },
        onSuccess: async (data) => {
            const orgId = (data as { member?: { organizationId?: string } } | undefined)?.member?.organizationId;
            if (orgId) {
                await authClient.organization.setActive({ organizationId: orgId });
            }
            await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
            await navigate({ to: '/organizations' });
        },
        onError: (err) => {
            const error = err as AcceptError;
            if (error?.code === 'INVITATION_NOT_FOUND') {
                void navigate({ to: '/organizations' });
            }
        },
    });

    useEffect(() => {
        if (isLoggedIn && isVerified && id && !accept.isSuccess && !accept.isPending) {
            accept.mutate();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isLoggedIn, isVerified, id]);

    const error = accept.error as AcceptError | null;

    if (!isLoggedIn) {
        return (
            <AuthLayout>
                <motion.div variants={fadeUp} className="flex flex-col items-center gap-2 text-center">
                    <UserPlus className="size-8 text-primary" aria-hidden="true" />
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">Invitación para unirte</h1>
                    <p className="text-sm text-muted-foreground">
                        Crea una cuenta con el correo al que llegó la invitación para aceptarla.
                    </p>
                </motion.div>
                <motion.p variants={fadeUp}>
                    <Button size="lg" className="w-full" asChild>
                        <Link
                            to="/register"
                            search={{ redirect: `/accept-invitation?id=${id ?? ''}` }}
                        >
                            Crear cuenta
                        </Link>
                    </Button>
                </motion.p>
                <motion.p variants={fadeUp} className="text-center text-sm text-muted-foreground">
                    <Link
                        to="/login"
                        search={{ redirect: `/accept-invitation?id=${id ?? ''}` }}
                        className="text-primary hover:underline"
                    >
                        Ya tengo cuenta
                    </Link>
                </motion.p>
            </AuthLayout>
        );
    }

    return (
        <AuthLayout>
            <motion.div variants={fadeUp} className="flex flex-col items-center gap-2 text-center">
                <UserPlus className="size-8 text-primary" aria-hidden="true" />
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Invitación para unirte</h1>
                <p className="text-sm text-muted-foreground">
                    Acepta la invitación para unirte a la organización con tu cuenta {session.user.email}.
                </p>
            </motion.div>

            {isLoggedIn && !isVerified && (
                <motion.div variants={fadeUp} className="flex flex-col gap-3">
                    <Alert>
                        <Mail className="size-4" aria-hidden="true" />
                        <AlertDescription>
                            Debes verificar tu correo <span className="font-medium">{session!.user.email}</span> antes de
                            unirte a la organización. Revisa tu bandeja y haz clic en el enlace de verificación.
                        </AlertDescription>
                    </Alert>
                    <Button
                        variant="outline"
                        className="w-full"
                        onClick={() => resend.mutate()}
                        disabled={resend.isPending}
                    >
                        {resend.isPending ? 'Enviando…' : 'Reenviar correo de verificación'}
                    </Button>
                </motion.div>
            )}

            {error && (
                <motion.div variants={fadeUp}>
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {error.message ?? 'No se pudo aceptar la invitación.'}
                        </AlertDescription>
                    </Alert>
                </motion.div>
            )}

            {!accept.isSuccess && (
                <motion.p variants={fadeUp}>
                    <Button
                        size="lg"
                        className="w-full"
                        onClick={() => accept.mutate()}
                        disabled={!id || !isVerified || accept.isPending}
                    >
                        {accept.isPending ? 'Aceptando…' : 'Aceptar invitación'}
                    </Button>
                </motion.p>
            )}

            {accept.isSuccess && (
                <motion.div variants={fadeUp} className="flex flex-col items-center gap-2 text-center">
                    <CheckCircle2 className="size-8 text-primary" aria-hidden="true" />
                    <p className="text-sm text-muted-foreground">¡Ya eres miembro de la organización!</p>
                </motion.div>
            )}
        </AuthLayout>
    );
}
