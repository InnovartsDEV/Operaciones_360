import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Member } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

export function MemberUserForm({ member, onDone }: { member: Member; onDone: () => void }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [name, setName] = useState(member.user.name);
    const [email, setEmail] = useState(member.user.email);
    const [username, setUsername] = useState(member.user.username ?? '');

    const update = useMutation({
        mutationFn: () =>
            apiClient.patch(`/api/members/${member.id}/user`, {
                name,
                email,
                username: username.trim() ? username.trim() : undefined,
            }),
        onSuccess: async () => {
            toast.success('Datos del miembro actualizados.');
            await queryClient.invalidateQueries({ queryKey: ['members'] });
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        update.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>Editar datos del miembro</DialogTitle>
                <DialogDescription>
                    Actualiza el nombre, correo y usuario de la cuenta de {member.user.name}.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {update.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(update.error as ApiError).message ?? 'No se pudieron actualizar los datos.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="member-name">Nombre</Label>
                    <Input
                        id="member-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        maxLength={120}
                    />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="member-email">Correo</Label>
                    <Input
                        id="member-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                    />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="member-username">Usuario</Label>
                    <Input
                        id="member-username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        minLength={3}
                        maxLength={50}
                    />
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={update.isPending || !isOnline}>
                        {update.isPending ? 'Guardando…' : 'Guardar'}
                    </Button>
                </div>
            </form>
        </>
    );
}
