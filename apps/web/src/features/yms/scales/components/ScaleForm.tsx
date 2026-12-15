import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Scale, CreateScale } from '@repo/shared';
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
import { useOnlineStatus } from '../../../../hooks/use-online-status';

export const scalesQueryKey = ['scales'] as const;

const emptyForm: CreateScale = {
    code: '',
    name: '',
    maxCapacity: null,
    active: true,
};

export function ScaleForm({
    scale,
    onDone,
}: {
    scale?: Scale;
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<CreateScale>(
        scale
            ? {
                  code: scale.code,
                  name: scale.name,
                  maxCapacity: scale.maxCapacity,
                  active: scale.active,
              }
            : emptyForm,
    );

    const save = useMutation({
        mutationFn: async () => {
            if (scale) {
                return apiClient.patch<Scale>(`/api/scales/${scale.id}`, form);
            }
            return apiClient.post<Scale>('/api/scales', form);
        },
        onSuccess: async () => {
            toast.success(scale ? 'Báscula actualizada.' : 'Báscula creada.');
            await queryClient.invalidateQueries({ queryKey: scalesQueryKey });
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
                <DialogTitle>{scale ? 'Editar báscula' : 'Crear báscula'}</DialogTitle>
                <DialogDescription>
                    {scale ? 'Modifica los datos de la báscula.' : 'Completa los datos para crear una báscula.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-4">
                    {save.error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(save.error as ApiError).message ?? 'No se pudo guardar la báscula.'}
                            </AlertDescription>
                        </Alert>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="scale-code">Código</Label>
                            <Input
                                id="scale-code"
                                required
                                value={form.code}
                                onChange={(e) => setForm({ ...form, code: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="scale-name">Nombre</Label>
                            <Input
                                id="scale-name"
                                required
                                value={form.name}
                                onChange={(e) => {
                                    const name = e.target.value;
                                    setForm((prev) => ({ ...prev, name, code: codeFromName(name) }));
                                }}
                            />
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="scale-max-capacity">Capacidad máxima</Label>
                            <Input
                                id="scale-max-capacity"
                                type="number"
                                min={0}
                                value={form.maxCapacity ?? ''}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        maxCapacity: e.target.value === '' ? null : Number(e.target.value),
                                    })
                                }
                            />
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Checkbox
                            id="scale-active"
                            checked={form.active ?? true}
                            onCheckedChange={(checked) => setForm({ ...form, active: checked === true })}
                        />
                        <Label htmlFor="scale-active" className="font-normal">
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
