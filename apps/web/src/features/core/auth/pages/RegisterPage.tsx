import { useState, type FormEvent } from 'react';
import { Link, useNavigate, getRouteApi } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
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

const routeApi = getRouteApi('/register');

export type RegisterSearch = {
    redirect?: string;
};



export function RegisterPage() {
    const navigate = useNavigate();
    const { redirect } = routeApi.useSearch();
    const [name, setName] = useState('');
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const { passwordMinLength } = useAuthBranding();

    const signUp = useMutation({
        mutationFn: async () => {
            if (!isPasswordValid(password, passwordMinLength)) throw new Error('La contraseña no cumple los requisitos.');
            const { data, error } = await authClient.signUp.email({
                name,
                email,
                password,
                username,
                callbackURL: redirect
                    ? `${window.location.origin}${redirect}`
                    : `${window.location.origin}/login`,
            });
            if (error) throw error;
            return data;
        },
        onSuccess: async () => {
            await navigate({ to: '/verify-email', search: { email, redirect } });
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        signUp.reset();
        signUp.mutate();
    }

    const error = signUp.error as { message?: string } | null;

    return (
        <AuthLayout>
            <motion.div variants={fadeUp} className="flex flex-col gap-1.5">
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Crear cuenta</h1>
                <p className="text-sm text-muted-foreground">Te enviaremos un correo para verificar tu cuenta.</p>
            </motion.div>

            {error && (
                <motion.div variants={fadeUp}>
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>{error.message ?? 'No se pudo crear la cuenta.'}</AlertDescription>
                    </Alert>
                </motion.div>
            )}

            <motion.form variants={fadeUp} onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="grid gap-2">
                    <Label htmlFor="name">Nombre</Label>
                    <Input
                        id="name"
                        type="text"
                        autoComplete="name"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                    />
                </div>

                <div className="grid gap-2">
                    <Label htmlFor="username">Usuario</Label>
                    <Input
                        id="username"
                        type="text"
                        autoComplete="username"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                    />
                </div>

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

                <div className="grid gap-2">
                    <Label htmlFor="password">Contraseña</Label>
                    <div className="relative">
                        <Input
                            id="password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            minLength={passwordMinLength}
                            required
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

                <Button type="submit" size="lg" className="w-full" disabled={signUp.isPending}>
                    {signUp.isPending ? 'Creando…' : 'Crear cuenta'}
                </Button>
            </motion.form>

            <motion.p variants={fadeUp} className="text-center text-sm text-muted-foreground">
                <Link to="/login" className="text-primary hover:underline">
                    Ya tengo cuenta
                </Link>
            </motion.p>
        </AuthLayout>
    );
}
