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
import { useOnlineStatus } from '../../../../hooks/use-online-status';

export const systemSettingsQueryKey = ['system-settings'] as const;

const DEFAULT_AUTH_GRADIENT_FROM = '#055114';
const DEFAULT_AUTH_GRADIENT_TO = '#0e8c2a';
const DEFAULT_PARTICLE_COLOR = '#055114';

export function SystemSettingsForm({ settings }: { settings: SystemSettings }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<UpdateSystemSettings>({
        maxLoginAttempts: settings.maxLoginAttempts,
        lockoutWindowMinutes: settings.lockoutWindowMinutes,
        sessionExpirationMinutes: settings.sessionExpirationMinutes,
        passwordMinLength: settings.passwordMinLength,
        authGradientFrom: settings.authGradientFrom,
        authGradientTo: settings.authGradientTo,
        particleColor: settings.particleColor,
    });

    const save = useMutation({
        mutationFn: () => apiClient.patch<SystemSettings>('/api/admin/system-settings', form),
        onSuccess: async () => {
            toast.success('Parámetros actualizados.');
            await queryClient.invalidateQueries({ queryKey: systemSettingsQueryKey });
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate();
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

            <div className="flex flex-col gap-3 border-t border-border pt-5">
                <h3 className="text-sm font-medium text-foreground">Personalización del login</h3>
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
                    <span className="text-sm font-medium text-foreground">Vista previa</span>
                    <div
                        className="flex h-24 items-center justify-center overflow-hidden rounded-lg border border-border"
                        style={{
                            background: `linear-gradient(135deg, ${form.authGradientFrom || DEFAULT_AUTH_GRADIENT_FROM} 0%, ${form.authGradientTo || DEFAULT_AUTH_GRADIENT_TO} 100%)`,
                        }}
                    >
                        <span
                            className="rounded-full px-3 py-1 text-xs font-semibold text-white"
                            style={{ backgroundColor: form.particleColor || DEFAULT_PARTICLE_COLOR }}
                        >
                            Operations360
                        </span>
                    </div>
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
