import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { clientPortalRegisterSchema, isPasswordValid, type ClientPortalRegister } from '@repo/shared';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { motion } from 'motion/react';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { fadeUp } from '../../../../lib/motion';
import { AuthLayout } from '../../../../components/AuthLayout';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { OnlineButton } from '@/components/OnlineButton';
import { sanitizeNit } from '@/lib/input-masks';
import { PasswordRequirements } from '../../../../components/PasswordRequirements';
import { usePasswordPolicy } from '../../../../hooks/use-password-policy';

type FieldName = keyof ClientPortalRegister;

const EMPTY_FORM: ClientPortalRegister = {
    name: '',
    documentNumber: '',
    contact: '',
    email: '',
    phone: '',
    address: '',
    password: '',
    confirmPassword: '',
};

function conflictField(message: string): FieldName | null {
    const text = message.toLowerCase();
    if (text.includes('documento')) return 'documentNumber';
    if (text.includes('correo')) return 'email';
    return null;
}

export function ClientRegisterForm({ slug, organizationName }: { slug?: string; organizationName?: string }) {
    const navigate = useNavigate();
    const [form, setForm] = useState<ClientPortalRegister>(EMPTY_FORM);
    const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldName, string>>>({});
    const [showPassword, setShowPassword] = useState(false);
    const passwordMinLength = usePasswordPolicy();

    const register = useMutation({
        mutationFn: (dto: ClientPortalRegister) =>
            apiClient.post<{ email: string }>(
                slug ? `/api/customer-portal/register/${encodeURIComponent(slug)}` : '/api/customer-portal/register',
                dto,
            ),
        onSuccess: async ({ email }) => {
            await navigate({ to: '/verify-email', search: { email, redirect: '/portal' } });
        },
        onError: (error) => {
            if (error instanceof ApiError && error.statusCode === 409) {
                const field = conflictField(error.message);
                if (field) setFieldErrors({ [field]: error.message });
            }
        },
    });

    function update(field: FieldName, value: string) {
        setForm((prev) => ({ ...prev, [field]: value }));
        setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        register.reset();
        const parsed = clientPortalRegisterSchema.safeParse(form);
        const passwordOk = isPasswordValid(form.password, passwordMinLength);
        if (!parsed.success || !passwordOk) {
            const next: Partial<Record<FieldName, string>> = {};
            for (const issue of parsed.success ? [] : parsed.error.issues) {
                const field = issue.path[0] as FieldName | undefined;
                if (field && !next[field]) next[field] = issue.message;
            }
            if (!passwordOk && !next.password) next.password = 'La contraseña no cumple los requisitos.';
            setFieldErrors(next);
            return;
        }
        setFieldErrors({});
        register.mutate(parsed.data);
    }

    const error = register.error as ApiError | null;
    const generalError =
        error && !(error.statusCode === 409 && conflictField(error.message)) ? error.message : null;

    const field = (
        name: FieldName,
        label: string,
        props: React.ComponentProps<typeof Input> = {},
    ) => (
        <div className="grid gap-2">
            <Label htmlFor={`reg-${name}`}>{label}</Label>
            <Input
                id={`reg-${name}`}
                value={form[name] ?? ''}
                aria-invalid={!!fieldErrors[name]}
                aria-describedby={fieldErrors[name] ? `reg-${name}-error` : undefined}
                onChange={(e) => update(name, name === 'documentNumber' ? sanitizeNit(e.target.value) : e.target.value)}
                {...props}
            />
            {fieldErrors[name] && (
                <p id={`reg-${name}-error`} className="text-xs text-destructive">
                    {fieldErrors[name]}
                </p>
            )}
        </div>
    );

    return (
        <AuthLayout>
            <motion.div variants={fadeUp} className="flex flex-col gap-1.5">
                <h1 className="text-2xl font-bold tracking-tight text-foreground">
                    {organizationName ? `Registro de clientes de ${organizationName}` : 'Registro de clientes'}
                </h1>
                <p className="text-sm text-muted-foreground">
                    Crea tu cuenta para solicitar y hacer seguimiento a tus servicios. Te enviaremos un
                    correo para verificarla.
                </p>
            </motion.div>

            {generalError && (
                <motion.div variants={fadeUp}>
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>{generalError ?? 'No se pudo crear la cuenta.'}</AlertDescription>
                    </Alert>
                </motion.div>
            )}

            <motion.form variants={fadeUp} onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
                {field('name', 'Razón social o nombre', { autoComplete: 'organization', required: true })}
                {field('documentNumber', 'NIT o número de identificación', {
                    autoComplete: 'off',
                    inputMode: 'numeric',
                    required: true,
                })}
                {field('contact', 'Persona de contacto (opcional)', { autoComplete: 'name' })}
                <div className="grid gap-4 sm:grid-cols-2">
                    {field('email', 'Correo electrónico', {
                        type: 'email',
                        autoComplete: 'email',
                        required: true,
                    })}
                    {field('phone', 'Teléfono', { type: 'tel', autoComplete: 'tel', required: true })}
                </div>
                {field('address', 'Dirección', { autoComplete: 'street-address', required: true })}
                <div className="grid gap-4 sm:grid-cols-2">
                    {field('password', 'Contraseña', {
                        type: showPassword ? 'text' : 'password',
                        autoComplete: 'new-password',
                        required: true,
                    })}
                    {field('confirmPassword', 'Confirmar contraseña', {
                        type: showPassword ? 'text' : 'password',
                        autoComplete: 'new-password',
                        required: true,
                    })}
                </div>
                <PasswordRequirements password={form.password} />
                <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="inline-flex items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    {showPassword ? 'Ocultar contraseñas' : 'Mostrar contraseñas'}
                </button>

                <OnlineButton type="submit" size="lg" className="w-full" disabled={register.isPending}>
                    {register.isPending ? 'Creando…' : 'Crear cuenta'}
                </OnlineButton>
            </motion.form>

            <motion.p variants={fadeUp} className="text-center text-sm text-muted-foreground">
                ¿Ya tienes cuenta?{' '}
                <Link to="/login" className="text-primary hover:underline">
                    Inicia sesión
                </Link>
            </motion.p>
        </AuthLayout>
    );
}
