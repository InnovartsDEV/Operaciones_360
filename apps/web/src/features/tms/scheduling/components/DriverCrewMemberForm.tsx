import { sanitizeDigits } from '@/lib/input-masks';
import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateDriverCrewMember, Driver, DriverCrewMember } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { schedulingKeys } from '../api/query-keys';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

const emptyForm: CreateDriverCrewMember = {
    name: '',
    documentNumber: '',
    role: '',
    email: '',
    driverId: null,
};

export function DriverCrewMemberForm({
    member,
    drivers,
    onDone,
}: {
    member?: DriverCrewMember;
    drivers?: Driver[];
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<CreateDriverCrewMember>(
        member
            ? {
                  name: member.name,
                  documentNumber: member.documentNumber,
                  role: member.role ?? '',
                  email: member.email ?? '',
                  driverId: member.driverId,
              }
            : emptyForm,
    );

    const save = useMutation({
        mutationFn: async () => {
            const payload = { ...form, email: form.email?.trim() || undefined };
            if (member) {
                return apiClient.patch<DriverCrewMember>(`/api/crew-members/${member.id}`, payload);
            }
            return apiClient.post<DriverCrewMember>('/api/crew-members', payload);
        },
        onSuccess: async () => {
            toast.success(member ? 'Miembro actualizado.' : 'Miembro creado.');
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: schedulingKeys.driverCrewMembers() }),
                queryClient.invalidateQueries({ queryKey: schedulingKeys.drivers() }),
            ]);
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
                <DialogTitle>{member ? 'Editar miembro de tripulación' : 'Crear miembro de tripulación'}</DialogTitle>
                <DialogDescription>
                    {member
                        ? 'Modifica los datos del miembro y su conductor asignado.'
                        : 'Registra un miembro de tripulación y, opcionalmente, asígnalo a un conductor.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-4">
                    {save.error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(save.error as ApiError).message ?? 'No se pudo guardar el miembro.'}
                            </AlertDescription>
                        </Alert>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="crew-member-name">Nombre</Label>
                            <Input
                                id="crew-member-name"
                                required
                                value={form.name}
                                onChange={(e) => setForm({ ...form, name: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="crew-member-document">Cédula</Label>
                            <Input
                                id="crew-member-document"
                                required
                                value={form.documentNumber}
                                inputMode="numeric"
                                maxLength={11}
                                onChange={(e) => setForm({ ...form, documentNumber: sanitizeDigits(e.target.value, 11) })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="crew-member-role">Rol (opcional)</Label>
                            <Input
                                id="crew-member-role"
                                placeholder="Ej: Ayudante, Operador"
                                value={form.role ?? ''}
                                onChange={(e) => setForm({ ...form, role: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="crew-member-email">Correo (opcional)</Label>
                            <Input
                                id="crew-member-email"
                                type="email"
                                placeholder="correo@ejemplo.com"
                                value={form.email ?? ''}
                                onChange={(e) => setForm({ ...form, email: e.target.value })}
                            />
                            <p className="text-muted-foreground text-xs">
                                Sin correo no se le podrá notificar cuando se le asigne un servicio o ruta fija.
                            </p>
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="crew-member-driver">Conductor</Label>
                            <Select
                                value={form.driverId ?? '__none__'}
                                onValueChange={(value) =>
                                    setForm({ ...form, driverId: value === '__none__' ? null : value })
                                }
                            >
                                <SelectTrigger id="crew-member-driver" className="w-full">
                                    <SelectValue placeholder="Sin asignar" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="__none__">Sin asignar</SelectItem>
                                    {drivers?.map((driver) => (
                                        <SelectItem key={driver.id} value={driver.id}>
                                            {driver.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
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
