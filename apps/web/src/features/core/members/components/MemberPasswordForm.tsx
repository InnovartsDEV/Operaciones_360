import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { isPasswordValid, type Member } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { PasswordRequirements } from '../../../../components/PasswordRequirements';
import { usePasswordPolicy } from '../../../../hooks/use-password-policy';

export function MemberPasswordForm({ member, onDone }: { member: Member; onDone: () => void }) {
    const isOnline = useOnlineStatus();
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [localError, setLocalError] = useState<string | null>(null);
    const passwordMinLength = usePasswordPolicy();
    const passwordOk = isPasswordValid(password, passwordMinLength);

    const setMemberPassword = useMutation({
        mutationFn: () => apiClient.post(`/api/members/${member.id}/password`, { newPassword: password }),
        onSuccess: () => {
            toast.success('Contraseña actualizada. Se cerraron las sesiones del miembro.');
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (!passwordOk) {
            setLocalError('La contraseña no cumple los requisitos.');
            return;
        }
        if (password !== confirm) {
            setLocalError('Las contraseñas no coinciden.');
            return;
        }
        setLocalError(null);
        setMemberPassword.mutate();
    }

    const errorText = localError ?? (setMemberPassword.error as ApiError | null)?.message;

    return (
        <>
            <DialogHeader>
                <DialogTitle>Restablecer contraseña</DialogTitle>
                <DialogDescription>
                    Define una contraseña nueva para {member.user.name} ({member.user.email}). Sus sesiones
                    activas se cerrarán y deberá iniciar sesión con la contraseña nueva.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {errorText && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>{errorText}</AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="member-password">Contraseña nueva</Label>
                    <Input
                        id="member-password"
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        autoComplete="new-password"
                        aria-describedby="member-password-rules"
                    />
                    <PasswordRequirements id="member-password-rules" password={password} />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="member-password-confirm">Confirmar contraseña</Label>
                    <Input
                        id="member-password-confirm"
                        type="password"
                        value={confirm}
                        onChange={(e) => setConfirm(e.target.value)}
                        required
                        autoComplete="new-password"
                    />
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={setMemberPassword.isPending || !passwordOk || !isOnline}>
                        {setMemberPassword.isPending ? 'Guardando…' : 'Restablecer'}
                    </Button>
                </div>
            </form>
        </>
    );
}
