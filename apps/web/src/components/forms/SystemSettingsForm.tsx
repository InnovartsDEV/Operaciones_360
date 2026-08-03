import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { SystemSettings, UpdateSystemSettings } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Alert, AlertDescription } from '../ui/alert';

export const systemSettingsQueryKey = ['system-settings'] as const;

export function SystemSettingsForm({ settings }: { settings: SystemSettings }) {
    const queryClient = useQueryClient();
    const [form, setForm] = useState<UpdateSystemSettings>({
        maxLoginAttempts: settings.maxLoginAttempts,
        lockoutWindowMinutes: settings.lockoutWindowMinutes,
        sessionExpirationMinutes: settings.sessionExpirationMinutes,
        passwordMinLength: settings.passwordMinLength,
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
                <Button type="submit" disabled={save.isPending}>
                    {save.isPending ? 'Guardando…' : 'Guardar'}
                </Button>
            </div>
        </form>
    );
}
