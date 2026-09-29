import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateTreatment, Treatment, TreatmentWithWasteTypeIds } from '@repo/shared';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import { ParameterCheckboxList } from '../ParameterCheckboxList';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { Checkbox } from '../ui/checkbox';
import { Alert, AlertDescription } from '../ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { useOnlineStatus } from '../../hooks/use-online-status';

export const treatmentsQueryKey = ['treatments'] as const;

const emptyForm: CreateTreatment = {
    code: '',
    name: '',
    description: null,
    active: true,
};

function toForm(treatment: Treatment): CreateTreatment {
    return {
        code: treatment.code,
        name: treatment.name,
        description: treatment.description,
        active: treatment.active,
    };
}

export function TreatmentForm({
    treatment,
    onDone,
}: {
    treatment?: TreatmentWithWasteTypeIds;
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<CreateTreatment>(
        treatment ? toForm(treatment) : emptyForm,
    );
    const [wasteTypeIds, setWasteTypeIds] = useState<string[]>(
        treatment?.wasteTypeIds ?? [],
    );

    const save = useMutation({
        mutationFn: async () => {
            if (treatment) {
                return apiClient.patch<Treatment>(`/api/treatments/${treatment.id}`, form);
            }
            return apiClient.post<Treatment>('/api/treatments', form);
        },
        onSuccess: async (created) => {
            await syncWasteTypes(treatment?.id ?? created.id);
            toast.success(treatment ? 'Tratamiento actualizado.' : 'Tratamiento creado.');
            await queryClient.invalidateQueries({ queryKey: treatmentsQueryKey });
            onDone();
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo guardar el tratamiento.');
        },
    });

    async function syncWasteTypes(id: string) {
        const current = treatment?.wasteTypeIds ?? [];
        const toAssign = wasteTypeIds.filter((wt) => !current.includes(wt));
        const toRemove = current.filter((wt) => !wasteTypeIds.includes(wt));
        await Promise.all([
            ...toAssign.map((wt) =>
                apiClient.post<void>(`/api/treatments/${id}/waste-types`, { wasteTypeId: wt }),
            ),
            ...toRemove.map((wt) =>
                apiClient.delete<void>(`/api/treatments/${id}/waste-types/${wt}`),
            ),
        ]);
    }

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>{treatment ? 'Editar tratamiento' : 'Crear tratamiento'}</DialogTitle>
                <DialogDescription>
                    {treatment
                        ? 'Modifica los datos del tratamiento y sus tipos de residuo.'
                        : 'Completa los datos para crear un tratamiento.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo guardar el tratamiento.'}
                        </AlertDescription>
                    </Alert>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-2">
                        <Label htmlFor="treatment-code">Código</Label>
                        <Input
                            id="treatment-code"
                            required
                            value={form.code}
                            onChange={(e) => setForm({ ...form, code: e.target.value })}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="treatment-name">Nombre</Label>
                        <Input
                            id="treatment-name"
                            required
                            value={form.name}
                            onChange={(e) => setForm({ ...form, name: e.target.value })}
                        />
                    </div>
                    <div className="grid gap-2 sm:col-span-2">
                        <Label htmlFor="treatment-description">Descripción</Label>
                        <Textarea
                            id="treatment-description"
                            maxLength={500}
                            value={form.description ?? ''}
                            onChange={(e) =>
                                setForm({ ...form, description: e.target.value || null })
                            }
                            className="min-h-20"
                        />
                    </div>
                </div>

                <div className="grid gap-2">
                    <Label>Tipos de residuo aplicables</Label>
                    <ParameterCheckboxList
                        code={WASTE_REQUEST_CATALOG_CODES.wasteType}
                        selected={wasteTypeIds}
                        onChange={setWasteTypeIds}
                        searchPlaceholder="Buscar tipo de residuo…"
                        searchLabel="Buscar tipo de residuo"
                    />
                </div>

                <div className="flex items-center gap-2">
                    <Checkbox
                        id="treatment-active"
                        checked={form.active}
                        onCheckedChange={(checked) =>
                            setForm({ ...form, active: checked === true })
                        }
                    />
                    <Label htmlFor="treatment-active" className="font-normal">
                        Activo
                    </Label>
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
