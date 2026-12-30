import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isPasswordValid, setDriverPasswordSchema, type Driver } from '@repo/shared';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { schedulingKeys } from '../api/query-keys';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { PasswordRequirements } from '@/components/PasswordRequirements';
import { usePasswordPolicy } from '@/hooks/use-password-policy';

export function DriverPortalAccessForm({ driver, onDone }: { driver: Driver; onDone: () => void }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    const passwordMinLength = usePasswordPolicy();
    const parseResult = setDriverPasswordSchema.safeParse({ password });
    const policyOk = isPasswordValid(password, passwordMinLength);
    const passwordError =
        submitted && !parseResult.success
            ? parseResult.error.issues[0]?.message
            : submitted && !policyOk
              ? 'La contraseña no cumple los requisitos.'
              : null;
    const confirmError = submitted && password !== confirmPassword ? 'Las contraseñas no coinciden.' : null;

    const save = useMutation({
        mutationFn: () =>
            apiClient.post<{ userId: string; created: boolean }>(`/api/drivers/${driver.id}/portal-access/password`, {
                password,
            }),
        onSuccess: async ({ created }) => {
            toast.success(created ? 'Usuario creado con la contraseña indicada.' : 'Contraseña actualizada.');
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.drivers() });
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setSubmitted(true);
        if (!parseResult.success || !policyOk || password !== confirmPassword) {
            toast.error('Revisa la contraseña ingresada.');
            return;
        }
        save.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>{driver.userId ? 'Cambiar contraseña' : 'Crear usuario y contraseña'}</DialogTitle>
                <DialogDescription>
                    {driver.userId
                        ? 'Define una nueva contraseña para el acceso de este conductor a la app.'
                        : 'Crea el acceso a la app de conductores con una contraseña definida por ti.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-4">
                    {save.error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(save.error as ApiError).message ?? 'No se pudo guardar la contraseña.'}
                            </AlertDescription>
                        </Alert>
                    )}
                    <div className="grid gap-2">
                        <Label htmlFor="driver-access-email">Usuario (correo)</Label>
                        <Input id="driver-access-email" readOnly disabled value={driver.email ?? ''} />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="driver-access-password">Contraseña</Label>
                        <div className="relative">
                            <Input
                                id="driver-access-password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="new-password"
                                aria-invalid={!!passwordError}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                aria-describedby="driver-access-password-rules"
                                className="pr-9"
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword((value) => !value)}
                                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                                aria-pressed={showPassword}
                                className="absolute top-1/2 right-2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                            >
                                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                            </button>
                        </div>
                        {passwordError && <p className="text-xs text-destructive">{passwordError}</p>}
                        <PasswordRequirements id="driver-access-password-rules" password={password} />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="driver-access-confirm-password">Confirmar contraseña</Label>
                        <div className="relative">
                            <Input
                                id="driver-access-confirm-password"
                                type={showConfirmPassword ? 'text' : 'password'}
                                autoComplete="new-password"
                                aria-invalid={!!confirmError}
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                className="pr-9"
                            />
                            <button
                                type="button"
                                onClick={() => setShowConfirmPassword((value) => !value)}
                                aria-label={
                                    showConfirmPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'
                                }
                                aria-pressed={showConfirmPassword}
                                className="absolute top-1/2 right-2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                            >
                                {showConfirmPassword ? (
                                    <EyeOff className="size-4" />
                                ) : (
                                    <Eye className="size-4" />
                                )}
                            </button>
                        </div>
                        {confirmError && <p className="text-xs text-destructive">{confirmError}</p>}
                    </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending || !isOnline}>
                        {save.isPending ? 'Guardando…' : 'Guardar'}
                    </Button>
                </div>
            </form>
        </>
    );
}
