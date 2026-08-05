import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Client, CreateClient } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Checkbox } from '../ui/checkbox';
import { Alert, AlertDescription } from '../ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';

export const clientsQueryKey = ['clients'] as const;

const emptyForm: CreateClient = {
    code: '',
    name: '',
    creditStatus: 'AL_DIA',
    active: true,
};

export function ClientForm({ client, onDone }: { client?: Client; onDone: () => void }) {
    const queryClient = useQueryClient();
    const [form, setForm] = useState<CreateClient>(
        client
            ? {
                  code: client.code,
                  name: client.name,
                  creditStatus: client.creditStatus,
                  active: client.active,
              }
            : emptyForm,
    );

    const save = useMutation({
        mutationFn: async () => {
            if (client) {
                return apiClient.patch<Client>(`/api/clients/${client.id}`, form);
            }
            return apiClient.post<Client>('/api/clients', form);
        },
        onSuccess: async () => {
            toast.success(client ? 'Cliente actualizado.' : 'Cliente creado.');
            await queryClient.invalidateQueries({ queryKey: clientsQueryKey });
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>{client ? 'Editar cliente' : 'Crear cliente'}</DialogTitle>
                <DialogDescription>
                    {client ? 'Modifica los datos del cliente.' : 'Completa los datos para crear un cliente.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-4">
                    {save.error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(save.error as ApiError).message ?? 'No se pudo guardar el cliente.'}
                            </AlertDescription>
                        </Alert>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="client-code">Código (NIT/Documento)</Label>
                            <Input
                                id="client-code"
                                required
                                value={form.code}
                                onChange={(e) => setForm({ ...form, code: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-name">Razón social</Label>
                            <Input
                                id="client-name"
                                required
                                value={form.name}
                                onChange={(e) => setForm({ ...form, name: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="client-credit-status">Estado de cartera</Label>
                            <Input
                                id="client-credit-status"
                                required
                                value={form.creditStatus}
                                onChange={(e) => setForm({ ...form, creditStatus: e.target.value })}
                            />
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Checkbox
                            id="client-active"
                            checked={form.active ?? true}
                            onCheckedChange={(checked) => setForm({ ...form, active: checked === true })}
                        />
                        <Label htmlFor="client-active" className="font-normal">
                            Activo
                        </Label>
                    </div>
                </div>
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending}>
                        {save.isPending ? 'Guardando…' : 'Guardar'}
                    </Button>
                </div>
            </form>
        </>
    );
}
