import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateTariff, Tariff } from '@repo/shared';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import { useParametersForType } from '../../lib/waste-request-catalogs';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Alert, AlertDescription } from '../ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

export const tariffsQueryKey = ['tariffs'] as const;

const emptyForm: CreateTariff = {
    name: '',
    value: 0,
    annualIncreasePercent: 0,
    status: 'ACTIVA',
    expiresAt: null,
    vehicleTypeId: null,
};

// VENCIDA is derived server-side (read-only) — a tariff shown as VENCIDA is
// always stored as ACTIVA underneath, so editing it starts from ACTIVA.
function toForm(tariff: Tariff): CreateTariff {
    return {
        name: tariff.name,
        value: tariff.value,
        annualIncreasePercent: tariff.annualIncreasePercent,
        status: tariff.status === 'VENCIDA' ? 'ACTIVA' : tariff.status,
        expiresAt: tariff.expiresAt ? tariff.expiresAt.slice(0, 10) : null,
        vehicleTypeId: tariff.vehicleTypeId,
    };
}

export function TariffForm({ tariff, onDone }: { tariff?: Tariff; onDone: () => void }) {
    const queryClient = useQueryClient();
    const [form, setForm] = useState<CreateTariff>(tariff ? toForm(tariff) : emptyForm);

    const vehicleTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType);

    const save = useMutation({
        mutationFn: async () => {
            if (tariff) {
                return apiClient.patch<Tariff>(`/api/tariffs/${tariff.id}`, form);
            }
            return apiClient.post<Tariff>('/api/tariffs', form);
        },
        onSuccess: async () => {
            toast.success(tariff ? 'Tarifa actualizada.' : 'Tarifa creada.');
            await queryClient.invalidateQueries({ queryKey: tariffsQueryKey });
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
                <DialogTitle>{tariff ? 'Editar tarifa' : 'Crear tarifa'}</DialogTitle>
                <DialogDescription>
                    {tariff
                        ? 'Modifica los datos de la tarifa.'
                        : 'Completa los datos para crear una tarifa.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo guardar la tarifa.'}
                        </AlertDescription>
                    </Alert>
                )}

                <div className="grid gap-2">
                    <Label htmlFor="tariff-name">Nombre</Label>
                    <Input
                        id="tariff-name"
                        required
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                    />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-2">
                        <Label htmlFor="tariff-value">Valor de la tarifa</Label>
                        <Input
                            id="tariff-value"
                            type="number"
                            min={0}
                            step="0.01"
                            required
                            value={form.value}
                            onChange={(e) => setForm({ ...form, value: Number(e.target.value) })}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="tariff-increase">Incremento anual (%)</Label>
                        <Input
                            id="tariff-increase"
                            type="number"
                            min={0}
                            max={100}
                            step="0.01"
                            value={form.annualIncreasePercent}
                            onChange={(e) =>
                                setForm({ ...form, annualIncreasePercent: Number(e.target.value) })
                            }
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="tariff-status">Estado</Label>
                        <Select
                            value={form.status}
                            onValueChange={(value) =>
                                setForm({ ...form, status: value as CreateTariff['status'] })
                            }
                        >
                            <SelectTrigger id="tariff-status" className="w-full">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="ACTIVA">Activa</SelectItem>
                                <SelectItem value="INACTIVA">Inactiva</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="tariff-expires">Fecha de vencimiento</Label>
                        <Input
                            id="tariff-expires"
                            type="date"
                            value={form.expiresAt ?? ''}
                            onChange={(e) =>
                                setForm({ ...form, expiresAt: e.target.value || null })
                            }
                        />
                    </div>
                    <div className="grid gap-2 sm:col-span-2">
                        <Label htmlFor="tariff-vehicle-type">Tipo de vehículo</Label>
                        <Select
                            value={form.vehicleTypeId ?? '__none__'}
                            onValueChange={(value) =>
                                setForm({ ...form, vehicleTypeId: value === '__none__' ? null : value })
                            }
                        >
                            <SelectTrigger id="tariff-vehicle-type" className="w-full">
                                <SelectValue placeholder="Sin tipo de vehículo asociado" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="__none__">Sin tipo de vehículo asociado</SelectItem>
                                {vehicleTypes.data?.map((parameter) => (
                                    <SelectItem key={parameter.id} value={parameter.id}>
                                        {parameter.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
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
