import { useState, type FormEvent } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { motion } from 'motion/react';
import { authClient } from '../lib/auth-client';
import { safeRedirect } from '../lib/safe-redirect';
import { sessionQueryKey, sessionQueryOptions } from '../lib/session';
import { externalHomePath } from '../lib/roles';
import { resolvePostLoginPath } from '../lib/organization';
import { fadeUp } from '../lib/motion';
import { AuthLayout } from '../components/AuthLayout';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Button } from '../components/ui/button';
import { Alert, AlertDescription } from '../components/ui/alert';

type LoginSearch = {
    redirect?: string;
};

export const Route = createFileRoute('/login')({
    validateSearch: (search: Record<string, unknown>): LoginSearch => ({
        redirect: safeRedirect(search.redirect),
    }),
    component: LoginPage,
});

function LoginPage() {
    const queryClient = useQueryClient();
    const { redirect } = Route.useSearch();
    const [identifier, setIdentifier] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);

    const signIn = useMutation({
        mutationFn: async () => {
            const value = identifier.trim();
            const isEmail = /\S+@\S+\.\S+/.test(value);
            const { data, error } = isEmail
                ? await authClient.signIn.email({ email: value, password })
                : await authClient.signIn.username({ username: value, password });
            if (error) throw error;
            return data;
        },
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
            const session = await queryClient.ensureQueryData(sessionQueryOptions());
            const destination =
                externalHomePath(session?.user.role) ?? (await resolvePostLoginPath(queryClient));
            window.location.assign(redirect ?? destination);
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        signIn.reset();
        signIn.mutate();
    }

    const error = signIn.error as { status?: number; message?: string } | null;

    return (
        <AuthLayout>
            <motion.div variants={fadeUp} className="flex flex-col gap-1.5">
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Iniciar sesión</h1>
                <p className="text-sm text-muted-foreground">Ingresa tus credenciales para acceder a tu cuenta.</p>
            </motion.div>

            {error && (
                <motion.div variants={fadeUp}>
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {error.status === 403
                                ? 'Verifica tu correo antes de iniciar sesión.'
                                : error.status === 429
                                  ? (error.message ?? 'Cuenta bloqueada temporalmente por demasiados intentos fallidos.')
                                  : (error.message ?? 'No se pudo iniciar sesión.')}
                        </AlertDescription>
                    </Alert>
                </motion.div>
            )}

            <motion.form variants={fadeUp} onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="grid gap-2">
                    <Label htmlFor="identifier">Usuario o correo electrónico</Label>
                    <Input
                        id="identifier"
                        type="text"
                        autoComplete="username"
                        required
                        placeholder="usuario@correo.com o nombre de usuario"
                        value={identifier}
                        className="h-10 px-3 md:text-foreground"
                        onChange={(e) => setIdentifier(e.target.value)}
                    />
                </div>

                <div className="grid gap-2">
                    <Label htmlFor="password">Contraseña</Label>
                <div className="relative">
                    <Input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        className="h-10 px-3 md:text-base"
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
                <Link
                    to="/forgot-password"
                    className="self-end text-sm text-muted-foreground transition-colors hover:text-primary hover:underline"
                >
                    ¿Olvidaste tu contraseña?
                </Link>
            </div>

                <Button type="submit" size="lg" className="h-11 w-full" disabled={signIn.isPending}>
                    {signIn.isPending ? 'Ingresando…' : 'Iniciar sesión'}
                </Button>
            </motion.form>

            <motion.p variants={fadeUp} className="text-center text-sm text-muted-foreground">
                
                <Link to="/portal/registro" className="text-primary hover:underline">
                    Registrarse como cliente
                </Link>
            </motion.p>
        </AuthLayout>
    );
}
