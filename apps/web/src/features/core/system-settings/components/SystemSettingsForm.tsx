import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { MAX_SESSION_MINUTES, type SystemSettings, type UpdateSystemSettings } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { ParticleBackground } from '../../../../components/ParticleBackground';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

export const systemSettingsQueryKey = ['system-settings'] as const;

const DEFAULT_AUTH_GRADIENT_FROM = '#055114';
const DEFAULT_AUTH_GRADIENT_TO = '#0e8c2a';
const DEFAULT_PARTICLE_COLOR = '#055114';

function useSaveSettings() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (payload: UpdateSystemSettings) =>
            apiClient.patch<SystemSettings>('/api/admin/system-settings', payload),
        onSuccess: async () => {
            toast.success('Parámetros actualizados.');
            await queryClient.invalidateQueries({ queryKey: systemSettingsQueryKey });
        },
    });
}

export function SecuritySettingsForm({ settings }: { settings: SystemSettings }) {
    const isOnline = useOnlineStatus();
    const save = useSaveSettings();
    const [form, setForm] = useState<UpdateSystemSettings>({
        maxLoginAttempts: settings.maxLoginAttempts,
        lockoutWindowMinutes: settings.lockoutWindowMinutes,
        sessionExpirationMinutes: settings.sessionExpirationMinutes,
        passwordMinLength: settings.passwordMinLength,
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate({
            maxLoginAttempts: form.maxLoginAttempts,
            lockoutWindowMinutes: form.lockoutWindowMinutes,
            sessionExpirationMinutes: form.sessionExpirationMinutes,
            passwordMinLength: form.passwordMinLength,
        });
    }

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {save.error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(save.error as ApiError).message ?? 'No se pudieron guardar los parámetros.'}
                    </AlertDescription>
                </Alert>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-2">
                    <Label htmlFor="max-login-attempts">Intentos máximos de inicio de sesión</Label>
                    <Input
                        id="max-login-attempts"
                        type="number"
                        min={1}
                        required
                        value={form.maxLoginAttempts ?? ''}
                        onChange={(e) => setForm({ ...form, maxLoginAttempts: Number(e.target.value) })}
                    />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="lockout-window">Ventana de bloqueo (minutos)</Label>
                    <Input
                        id="lockout-window"
                        type="number"
                        min={1}
                        required
                        value={form.lockoutWindowMinutes ?? ''}
                        onChange={(e) => setForm({ ...form, lockoutWindowMinutes: Number(e.target.value) })}
                    />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="session-expiration">Duración de sesión (minutos)</Label>
                    <Input
                        id="session-expiration"
                        type="number"
                        min={1}
                        max={MAX_SESSION_MINUTES}
                        required
                        value={form.sessionExpirationMinutes ?? ''}
                        onChange={(e) => setForm({ ...form, sessionExpirationMinutes: Number(e.target.value) })}
                    />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="password-min-length">Longitud mínima de contraseña</Label>
                    <Input
                        id="password-min-length"
                        type="number"
                        min={4}
                        required
                        value={form.passwordMinLength ?? ''}
                        onChange={(e) => setForm({ ...form, passwordMinLength: Number(e.target.value) })}
                    />
                </div>
            </div>

            <div className="flex justify-end">
                <Button type="submit" disabled={save.isPending || !isOnline}>
                    {save.isPending ? 'Guardando…' : 'Guardar'}
                </Button>
            </div>
        </form>
    );
}

export function LoginCustomizationForm({ settings }: { settings: SystemSettings }) {
    const isOnline = useOnlineStatus();
    const save = useSaveSettings();
    const [form, setForm] = useState<UpdateSystemSettings>({
        authGradientFrom: settings.authGradientFrom,
        authGradientTo: settings.authGradientTo,
        particleColor: settings.particleColor,
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate({
            authGradientFrom: form.authGradientFrom,
            authGradientTo: form.authGradientTo,
            particleColor: form.particleColor,
        });
    }

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {save.error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(save.error as ApiError).message ?? 'No se pudieron guardar los parámetros.'}
                    </AlertDescription>
                </Alert>
            )}

            <p className="text-xs text-muted-foreground">
                Colores del panel izquierdo (gradiente detrás del logo) y de las partículas de la
                pantalla de inicio de sesión. Use el selector o escriba el código hex.
            </p>

            <div className="flex flex-wrap gap-6">
                <ColorField
                    id="auth-gradient-from"
                    label="Gradiente — color inicial"
                    value={form.authGradientFrom ?? ''}
                    defaultValue={DEFAULT_AUTH_GRADIENT_FROM}
                    onChange={(value) => setForm({ ...form, authGradientFrom: value })}
                />
                <ColorField
                    id="auth-gradient-to"
                    label="Gradiente — color final"
                    value={form.authGradientTo ?? ''}
                    defaultValue={DEFAULT_AUTH_GRADIENT_TO}
                    onChange={(value) => setForm({ ...form, authGradientTo: value })}
                />
                <ColorField
                    id="particle-color"
                    label="Color de partículas"
                    value={form.particleColor ?? ''}
                    defaultValue={DEFAULT_PARTICLE_COLOR}
                    onChange={(value) => setForm({ ...form, particleColor: value })}
                />
            </div>

            <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-medium text-foreground">Vista previa</span>
                    <span className="text-xs text-muted-foreground">
                        Se actualiza con los colores seleccionados.
                    </span>
                </div>
                <LoginPreview
                    gradientFrom={form.authGradientFrom ?? ''}
                    gradientTo={form.authGradientTo ?? ''}
                    particleColor={form.particleColor ?? ''}
                />
            </div>

            <div className="flex justify-end">
                <Button type="submit" disabled={save.isPending || !isOnline}>
                    {save.isPending ? 'Guardando…' : 'Guardar'}
                </Button>
            </div>
        </form>
    );
}

function LoginPreview({
    gradientFrom,
    gradientTo,
    particleColor,
}: {
    gradientFrom: string;
    gradientTo: string;
    particleColor: string;
}) {
    const from = gradientFrom || DEFAULT_AUTH_GRADIENT_FROM;
    const to = gradientTo || DEFAULT_AUTH_GRADIENT_TO;
    const particle = particleColor || DEFAULT_PARTICLE_COLOR;

    return (
        <div
            className="overflow-hidden rounded-lg border border-border bg-background"
            role="img"
            aria-label="Vista previa de la pantalla de inicio de sesión con los colores seleccionados"
        >
            <div className="grid min-h-80 sm:grid-cols-2">
                <div
                    className="relative flex min-h-32 flex-col justify-between overflow-hidden p-6 text-white"
                    style={{
                        background: `linear-gradient(135deg, ${from} 0%, ${to} 100%)`,
                    }}
                >
                    <div className="flex flex-1 items-center justify-center">
                        <img
                            src="/Logo-light.webp"
                            alt=""
                            className="h-16 w-auto max-w-full object-contain drop-shadow-[0_8px_24px_rgba(0,0,0,0.25)]"
                        />
                    </div>
                    <div className="flex justify-between border-t border-white/20 pt-3 text-[10px] text-white/80">
                        <span>© 2026 Operations360</span>
                        <span>Versión 1.0.0</span>
                    </div>
                </div>

                <div className="relative flex items-center justify-center overflow-hidden bg-background p-6">
                    <ParticleBackground id="login-branding-preview" color={particle} />
                    <div className="relative z-10 flex w-full max-w-[230px] flex-col gap-3">
                        <div className="flex flex-col gap-0.5">
                            <span className="text-lg font-bold tracking-tight text-foreground">
                                Iniciar sesión
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                                Ingresa tus credenciales para acceder a tu cuenta.
                            </span>
                        </div>

                        <div className="flex flex-col gap-1">
                            <span className="text-[11px] font-medium text-foreground">
                                Usuario o correo electrónico
                            </span>
                            <div className="flex h-8 items-center rounded-md border border-input px-2.5 text-[11px] text-muted-foreground">
                                usuario@correo.com
                            </div>
                        </div>

                        <div className="flex flex-col gap-1">
                            <span className="text-[11px] font-medium text-foreground">Contraseña</span>
                            <div className="flex h-8 items-center rounded-md border border-input px-2.5 text-[11px] text-muted-foreground">
                                ••••••••
                            </div>
                            <span className="self-end text-[10px] text-muted-foreground">
                                ¿Olvidaste tu contraseña?
                            </span>
                        </div>

                        <div
                            className="flex h-8 items-center justify-center rounded-md text-xs font-medium text-white"
                            style={{ backgroundColor: from }}
                        >
                            Iniciar sesión
                        </div>

                        <span className="text-center text-[10px]" style={{ color: from }}>
                            Registrarse como cliente
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
}

function ColorField({
    id,
    label,
    value,
    defaultValue,
    onChange,
}: {
    id: string;
    label: string;
    value: string;
    defaultValue: string;
    onChange: (value: string) => void;
}) {
    return (
        <div className="flex flex-col gap-2">
            <Label htmlFor={id}>{label}</Label>
            <div className="flex items-center gap-2">
                <input
                    id={id}
                    type="color"
                    value={value || '#000000'}
                    onChange={(e) => onChange(e.target.value)}
                    aria-label={`${label} (selector de color)`}
                    className="size-9 shrink-0 cursor-pointer rounded-md border border-border bg-background p-1"
                />
                <Input
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    placeholder={defaultValue}
                    className="w-32 font-mono text-xs"
                    aria-label={`${label} (código hex)`}
                />
                {value && value !== defaultValue && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => onChange(defaultValue)}>
                        Restablecer
                    </Button>
                )}
            </div>
        </div>
    );
}
