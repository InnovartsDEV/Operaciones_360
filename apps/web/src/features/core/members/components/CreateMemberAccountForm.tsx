import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Role } from '@repo/shared';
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
import { PasswordRequirements } from '../../../../components/PasswordRequirements';

export function CreateMemberAccountForm({
    roles,
    onDone,
}: {
    roles: Role[] | undefined;
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [name, setName] = useState('');
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [role, setRole] = useState('member');

    const createAccount = useMutation({
        mutationFn: () =>
            apiClient.post('/api/members/account', { name, username, email, role }),
        onSuccess: async () => {
            toast.success('Cuenta creada. Se envió un correo para que defina su contraseña.');
            await queryClient.invalidateQueries({ queryKey: ['members'] });
            onDone();
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo crear la cuenta.');
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        createAccount.mutate();
    }

    return (
        <div className="flex flex-col gap-4 pt-2">
            <DialogHeader>
                <DialogTitle>Crear cuenta para miembro</DialogTitle>
                <DialogDescription>
                    Crearás la cuenta y lo agregarás a la organización. Le llegará un correo para definir su
                    contraseña.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {createAccount.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(createAccount.error as ApiError).message ?? 'No se pudo crear la cuenta.'}
                        </AlertDescription>
                    </Alert>
                )}

                <div className="grid gap-2">
                    <Label htmlFor="account-name">Nombre</Label>
                    <Input
                        id="account-name"
                        type="text"
                        autoComplete="off"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                    />
                </div>

                <div className="grid gap-2">
                    <Label htmlFor="account-username">Usuario</Label>
                    <Input
                        id="account-username"
                        type="text"
                        autoComplete="off"
                        minLength={3}
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                    />
                </div>

                <div className="grid gap-2">
                    <Label htmlFor="account-email">Correo electrónico</Label>
                    <Input
                        id="account-email"
                        type="email"
                        autoComplete="off"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                    />
                </div>

                <div className="grid gap-2">
                    <Label htmlFor="account-role">Rol</Label>
                    <Select value={role} onValueChange={setRole}>
                        <SelectTrigger id="account-role" className="w-full">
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

                <PasswordRequirements />

                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={createAccount.isPending || !isOnline}>
                        {createAccount.isPending ? 'Creando…' : 'Crear cuenta'}
                    </Button>
                </div>
            </form>
        </div>
    );
}
