import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { User } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

export const adminUsersQueryKey = ['admin-users'] as const;

const DURATION_OPTIONS = [
    { value: '3600', label: '1 hora' },
    { value: '86400', label: '24 horas' },
    { value: '604800', label: '7 días' },
    { value: 'permanent', label: 'Permanente' },
] as const;

export function BanUserForm({ user, onDone }: { user: User; onDone: () => void }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [banReason, setBanReason] = useState('');
    const [duration, setDuration] = useState<string>('86400');

    const ban = useMutation({
        mutationFn: () =>
            apiClient.post(`/api/admin/users/${user.id}/ban`, {
                banReason: banReason || undefined,
                banExpiresIn: duration === 'permanent' ? undefined : Number(duration),
            }),
        onSuccess: async () => {
            toast.success('Usuario desactivado.');
            await queryClient.invalidateQueries({ queryKey: adminUsersQueryKey });
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        ban.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>Desactivar usuario</DialogTitle>
                <DialogDescription>
                    {user.name} ({user.email}) no podrá iniciar sesión mientras esté desactivado. Sus sesiones
                    activas se cerrarán de inmediato.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {ban.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(ban.error as ApiError).message ?? 'No se pudo desactivar el usuario.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="ban-reason">Motivo (opcional)</Label>
                    <Input id="ban-reason" value={banReason} onChange={(e) => setBanReason(e.target.value)} />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="ban-duration">Duración</Label>
                    <Select value={duration} onValueChange={setDuration}>
                        <SelectTrigger id="ban-duration" className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {DURATION_OPTIONS.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                    {option.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" variant="destructive" disabled={ban.isPending || !isOnline}>
                        {ban.isPending ? 'Desactivando…' : 'Desactivar'}
                    </Button>
                </div>
            </form>
        </>
    );
}
