import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Role } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { authClient } from '../../../../lib/auth-client';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

export function InviteMemberForm({
    roles,
    organizationId,
    onDone,
}: {
    roles: Role[] | undefined;
    organizationId: string | undefined;
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [email, setEmail] = useState('');
    const [role, setRole] = useState('member');

    const invite = useMutation({
        mutationFn: async () => {
            if (!organizationId) throw new Error('No hay organización activa.');
            const { error } = await authClient.organization.inviteMember({ email, role, organizationId });
            if (error) throw error;
        },
        onSuccess: async () => {
            toast.success('Invitación enviada.');
            await queryClient.invalidateQueries({ queryKey: ['invitations'] });
            onDone();
        },
        onError: (error) => {
            toast.error((error as { message?: string }).message ?? 'No se pudo enviar la invitación.');
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        invite.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>Invitar miembro</DialogTitle>
                <DialogDescription>
                    Enviaremos un correo con el enlace para unirse a la organización.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {invite.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(invite.error as { message?: string }).message ?? 'No se pudo enviar la invitación.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="invite-email">Correo electrónico</Label>
                    <Input
                        id="invite-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                    />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="invite-role">Rol</Label>
                    <Select value={role} onValueChange={setRole}>
                        <SelectTrigger id="invite-role" className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {roles?.map((item) => (
                                <SelectItem key={item.name} value={item.name}>
                                    {item.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={invite.isPending || !isOnline}>
                        {invite.isPending ? 'Enviando…' : 'Enviar invitación'}
                    </Button>
                </div>
            </form>
        </>
    );
}
