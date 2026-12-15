import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Area, CreateArea } from '@repo/shared';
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

export const areasQueryKey = ['areas'] as const;

const emptyForm: CreateArea = { code: '', name: '', description: '', parentId: null, active: true };

export function AreaForm({
    area,
    areas,
    onDone,
}: {
    area?: Area;
    areas?: Area[];
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<CreateArea>(
        area
            ? {
                  code: area.code,
                  name: area.name,
                  description: area.description ?? '',
                  parentId: area.parentId,
                  active: area.active,
              }
            : emptyForm,
    );

    const save = useMutation({
        mutationFn: async () => {
            if (area) {
                return apiClient.patch<Area>(`/api/areas/${area.id}`, form);
            }
            return apiClient.post<Area>('/api/areas', form);
        },
        onSuccess: async () => {
            toast.success(area ? 'Área actualizada.' : 'Área creada.');
            await queryClient.invalidateQueries({ queryKey: areasQueryKey });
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
                <DialogTitle>{area ? 'Editar área' : 'Crear área'}</DialogTitle>
                <DialogDescription>
                    {area ? 'Modifica los datos del área.' : 'Completa los datos para crear un área.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-4">
                    {save.error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(save.error as ApiError).message ?? 'No se pudo guardar el área.'}
                            </AlertDescription>
                        </Alert>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="area-code">Código</Label>
                            <Input
                                id="area-code"
                                required
                                value={form.code}
                                onChange={(e) => setForm({ ...form, code: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="area-name">Nombre</Label>
                            <Input
                                id="area-name"
                                required
                                value={form.name}
                                onChange={(e) => {
                                    const name = e.target.value;
                                    setForm((prev) => ({ ...prev, name, code: codeFromName(name) }));
                                }}
                            />
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="area-parent">Área padre</Label>
                            <Select
                                value={form.parentId ?? 'none'}
                                onValueChange={(value) =>
                                    setForm({ ...form, parentId: value === 'none' ? null : value })
                                }
                            >
                                <SelectTrigger id="area-parent" className="w-full">
                                    <SelectValue placeholder="Sin área padre" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">Sin área padre</SelectItem>
                                    {areas
                                        ?.filter((candidate) => candidate.id !== area?.id)
                                        .map((candidate) => (
                                            <SelectItem key={candidate.id} value={candidate.id}>
                                                {candidate.name}
                                            </SelectItem>
                                        ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="area-description">Descripción</Label>
                            <Input
                                id="area-description"
                                value={form.description ?? ''}
                                onChange={(e) => setForm({ ...form, description: e.target.value })}
                            />
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Checkbox
                            id="area-active"
                            checked={form.active ?? true}
                            onCheckedChange={(checked) => setForm({ ...form, active: checked === true })}
                        />
                        <Label htmlFor="area-active" className="font-normal">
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
