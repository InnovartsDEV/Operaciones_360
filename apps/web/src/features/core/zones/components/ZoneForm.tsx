import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Zone, CreateZone } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { codeFromName } from '../../../../lib/code-from-name';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '../../../../components/ui/select';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

export const zonesQueryKey = ['zones'] as const;

const emptyForm: CreateZone = { code: '', name: '', description: '', boundary: '', parentId: null, active: true };

export function ZoneForm({
    zone,
    zones,
    onDone,
}: {
    zone?: Zone;
    zones?: Zone[];
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<CreateZone>(
        zone
            ? {
                  code: zone.code,
                  name: zone.name,
                  description: zone.description ?? '',
                  boundary: zone.boundary ?? '',
                  parentId: zone.parentId,
                  active: zone.active,
              }
            : emptyForm,
    );

    const save = useMutation({
        mutationFn: async () => {
            if (zone) {
                return apiClient.patch<Zone>(`/api/zones/${zone.id}`, form);
            }
            return apiClient.post<Zone>('/api/zones', form);
        },
        onSuccess: async () => {
            toast.success(zone ? 'Zona actualizada.' : 'Zona creada.');
            await queryClient.invalidateQueries({ queryKey: zonesQueryKey });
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
                <DialogTitle>{zone ? 'Editar zona' : 'Crear zona'}</DialogTitle>
                <DialogDescription>
                    {zone ? 'Modifica los datos de la zona.' : 'Completa los datos para crear una zona.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-4">
                    {save.error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(save.error as ApiError).message ?? 'No se pudo guardar la zona.'}
                            </AlertDescription>
                        </Alert>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="zone-code">Código</Label>
                            <Input
                                id="zone-code"
                                required
                                value={form.code}
                                onChange={(e) => setForm({ ...form, code: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="zone-name">Nombre</Label>
                            <Input
                                id="zone-name"
                                required
                                value={form.name}
                                onChange={(e) => {
                                    const name = e.target.value;
                                    setForm((prev) => ({ ...prev, name, code: codeFromName(name) }));
                                }}
                            />
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="zone-parent">Zona padre</Label>
                            <Select
                                value={form.parentId ?? 'none'}
                                onValueChange={(value) =>
                                    setForm({ ...form, parentId: value === 'none' ? null : value })
                                }
                            >
                                <SelectTrigger id="zone-parent" className="w-full">
                                    <SelectValue placeholder="Sin zona padre" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">Sin zona padre</SelectItem>
                                    {zones
                                        ?.filter((candidate) => candidate.id !== zone?.id)
                                        .map((candidate) => (
                                            <SelectItem key={candidate.id} value={candidate.id}>
                                                {candidate.name}
                                            </SelectItem>
                                        ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="zone-description">Descripción</Label>
                            <Input
                                id="zone-description"
                                value={form.description ?? ''}
                                onChange={(e) => setForm({ ...form, description: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="zone-boundary">Referencia / límite</Label>
                            <Input
                                id="zone-boundary"
                                value={form.boundary ?? ''}
                                onChange={(e) => setForm({ ...form, boundary: e.target.value })}
                            />
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Checkbox
                            id="zone-active"
                            checked={form.active ?? true}
                            onCheckedChange={(checked) => setForm({ ...form, active: checked === true })}
                        />
                        <Label htmlFor="zone-active" className="font-normal">
                            Activa
                        </Label>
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
