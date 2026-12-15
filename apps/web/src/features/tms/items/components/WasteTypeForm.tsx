import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateWasteType, WasteType } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { codeFromName } from '../../../../lib/code-from-name';
import { useBusinessTerms } from '../../../../lib/business-terms';
import { wasteTypesQueryKey } from '../lib/waste-types';
import {
    useParametersForType,
    WASTE_REQUEST_CATALOG_CODES,
    wasteRequestCatalogsQueryKey,
} from '../../../../lib/waste-request-catalogs';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

const emptyForm: CreateWasteType = {
    code: '',
    name: '',
    description: '',
    codigoRespel: '',
    peligroso: false,
    ordinario: false,
    defaultMeasurementUnitId: null,
    lockMeasurementUnit: false,
    active: true,
};

export function WasteTypeForm({ wasteType, onDone }: { wasteType?: WasteType; onDone: () => void }) {
    const isOnline = useOnlineStatus();
    const terms = useBusinessTerms();
    const queryClient = useQueryClient();
    const { data: measurementUnits } = useParametersForType(WASTE_REQUEST_CATALOG_CODES.measurementUnit);
    const kgUnitId = measurementUnits?.find((unit) => unit.code === 'KG')?.id ?? null;
    const [form, setForm] = useState<CreateWasteType>(
        wasteType
            ? {
                  code: wasteType.code,
                  name: wasteType.name,
                  description: wasteType.description ?? '',
                  codigoRespel: wasteType.codigoRespel ?? '',
                  peligroso: wasteType.peligroso,
                  ordinario: wasteType.ordinario,
                  defaultMeasurementUnitId: wasteType.defaultMeasurementUnitId,
                  lockMeasurementUnit: wasteType.lockMeasurementUnit,
                  active: wasteType.active,
              }
            : emptyForm,
    );

    const selectedUnitId = form.defaultMeasurementUnitId ?? kgUnitId ?? '';

    const save = useMutation({
        mutationFn: async () => {
            const payload: CreateWasteType = {
                ...form,
                defaultMeasurementUnitId: selectedUnitId || null,
                description: form.description?.trim() ? form.description : null,
                codigoRespel: form.codigoRespel?.trim() ? form.codigoRespel.trim() : null,
                lockMeasurementUnit: selectedUnitId ? (form.lockMeasurementUnit ?? false) : false,
            };
            if (wasteType) {
                return apiClient.patch<WasteType>(`/api/items/${wasteType.id}`, payload);
            }
            return apiClient.post<WasteType>('/api/items', payload);
        },
        onSuccess: async () => {
            toast.success(`${terms.itemTitle} ${wasteType ? 'actualizado' : 'creado'}.`);
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: wasteTypesQueryKey }),
                queryClient.invalidateQueries({ queryKey: wasteRequestCatalogsQueryKey }),
            ]);
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate();
    }

    const hasDefaultUnit = !!selectedUnitId;

    return (
        <>
            <DialogHeader>
                <DialogTitle>{wasteType ? 'Editar' : 'Crear'} {terms.item}</DialogTitle>
                <DialogDescription>
                    {wasteType ? 'Modifica los datos del' : 'Completa los datos para crear un'} {terms.item}.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-4">
                    {save.error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(save.error as ApiError).message ?? `No se pudo guardar el ${terms.item}.`}
                            </AlertDescription>
                        </Alert>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="waste-type-code">Código</Label>
                            <Input
                                id="waste-type-code"
                                required
                                value={form.code}
                                onChange={(e) => setForm({ ...form, code: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="waste-type-name">Nombre</Label>
                            <Input
                                id="waste-type-name"
                                required
                                value={form.name}
                                onChange={(e) => {
                                    const name = e.target.value;
                                    setForm((prev) => ({ ...prev, name, code: codeFromName(name) }));
                                }}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="waste-type-description">Descripción</Label>
                            <Input
                                id="waste-type-description"
                                value={form.description ?? ''}
                                onChange={(e) => setForm({ ...form, description: e.target.value })}
                            />
                        </div>
                        {terms.wasteEnabled && (
                        <div className="grid gap-2">
                            <Label htmlFor="waste-type-respel">Código RESPEL</Label>
                            <Input
                                id="waste-type-respel"
                                value={form.codigoRespel ?? ''}
                                onChange={(e) => setForm({ ...form, codigoRespel: e.target.value })}
                            />
                        </div>
                        )}
                    </div>
                    {terms.wasteEnabled && (
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                        <div className="flex items-center gap-2">
                            <Checkbox
                                id="waste-type-peligroso"
                                checked={form.peligroso ?? false}
                                onCheckedChange={(checked) => setForm({ ...form, peligroso: checked === true })}
                            />
                            <Label htmlFor="waste-type-peligroso" className="font-normal">
                                Peligroso (RESPEL)
                            </Label>
                        </div>
                        <div className="flex items-center gap-2">
                            <Checkbox
                                id="waste-type-ordinario"
                                checked={form.ordinario ?? false}
                                onCheckedChange={(checked) => setForm({ ...form, ordinario: checked === true })}
                            />
                            <Label htmlFor="waste-type-ordinario" className="font-normal">
                                Ordinario
                            </Label>
                        </div>
                    </div>
                    )}
                    <div className="grid gap-3 border-t border-border pt-4 sm:max-w-xs">
                        <div className="grid gap-2">
                            <Label htmlFor="waste-type-default-unit">Unidad de medida por defecto</Label>
                            <Select
                                value={selectedUnitId}
                                onValueChange={(value) => setForm({ ...form, defaultMeasurementUnitId: value })}
                            >
                                <SelectTrigger id="waste-type-default-unit" className="w-full">
                                    <SelectValue placeholder="Selecciona la unidad" />
                                </SelectTrigger>
                                <SelectContent>
                                    {measurementUnits?.map((unit) => (
                                        <SelectItem key={unit.id} value={unit.id}>
                                            {unit.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="flex items-center gap-2">
                            <Checkbox
                                id="waste-type-lock-unit"
                                checked={hasDefaultUnit && (form.lockMeasurementUnit ?? false)}
                                disabled={!hasDefaultUnit}
                                onCheckedChange={(checked) =>
                                    setForm({ ...form, lockMeasurementUnit: checked === true })
                                }
                            />
                            <Label htmlFor="waste-type-lock-unit" className="font-normal">
                                No permitir cambiar la unidad
                            </Label>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Checkbox
                            id="waste-type-active"
                            checked={form.active ?? true}
                            onCheckedChange={(checked) => setForm({ ...form, active: checked === true })}
                        />
                        <Label htmlFor="waste-type-active" className="font-normal">
                            Activo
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
