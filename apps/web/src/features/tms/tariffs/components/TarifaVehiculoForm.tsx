import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateTarifaVehiculo, TarifaVehiculo } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { useVehicleTypeParameters } from '../../../../lib/axle-configurations';
import { tarifasVehiculoQueryKey } from '../../../../lib/tariffs';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { CurrencyInput } from '../../../../components/CurrencyInput';
import { DatePicker } from '../../../../components/ui/date-picker';
import { Label } from '../../../../components/ui/label';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

const emptyForm: CreateTarifaVehiculo = {
    name: '',
    value: 0,
    annualIncreasePercent: 0,
    status: 'ACTIVA',
    expiresAt: null,
    vehicleTypeId: '',
};

function toForm(tarifa: TarifaVehiculo): CreateTarifaVehiculo {
    return {
        name: tarifa.name,
        value: tarifa.value,
        annualIncreasePercent: tarifa.annualIncreasePercent,
        status: tarifa.status === 'VENCIDA' ? 'ACTIVA' : tarifa.status,
        expiresAt: tarifa.expiresAt ? tarifa.expiresAt.slice(0, 10) : null,
        vehicleTypeId: tarifa.vehicleTypeId,
    };
}

export function TarifaVehiculoForm({
    tarifa,
    defaults,
    onDone,
    onSaved,
}: {
    tarifa?: TarifaVehiculo;
    defaults?: Partial<Pick<CreateTarifaVehiculo, 'vehicleTypeId'>>;
    onDone: () => void;
    onSaved?: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<CreateTarifaVehiculo>(
        tarifa
            ? toForm(tarifa)
            : { ...emptyForm, vehicleTypeId: defaults?.vehicleTypeId ?? emptyForm.vehicleTypeId },
    );
    const vehicleTypes = useVehicleTypeParameters();

    const save = useMutation({
        mutationFn: async () => {
            if (tarifa) {
                return apiClient.patch<TarifaVehiculo>(`/api/tariffs/vehicles/${tarifa.id}`, form);
            }
            return apiClient.post<TarifaVehiculo>('/api/tariffs/vehicles', form);
        },
        onSuccess: async () => {
            toast.success(tarifa ? 'Tarifa actualizada.' : 'Tarifa creada.');
            await queryClient.invalidateQueries({ queryKey: tarifasVehiculoQueryKey });
            if (onSaved) {
                onSaved();
                return;
            }
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate();
    }

    const canSubmit = !!form.name.trim() && form.value > 0 && !!form.vehicleTypeId;

    return (
        <>
            <DialogHeader className="shrink-0 border-b border-border px-5 py-4 pr-12">
                <DialogTitle>{tarifa ? 'Editar tarifa de vehículo' : 'Crear tarifa de vehículo'}</DialogTitle>
                <DialogDescription>
                    {tarifa
                        ? 'Modifica los datos de la tarifa.'
                        : 'Define el valor por viaje para un tipo de vehículo.'}
                </DialogDescription>
            </DialogHeader>
            <form
                onSubmit={handleSubmit}
                className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5"
            >
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo guardar la tarifa.'}
                        </AlertDescription>
                    </Alert>
                )}

                <div className="grid gap-2">
                    <Label htmlFor="tarifa-vehiculo-name">Nombre</Label>
                    <Input
                        id="tarifa-vehiculo-name"
                        required
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                    />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-2 sm:col-span-2">
                        <Label htmlFor="tarifa-vehiculo-type">Tipo de vehículo</Label>
                        <Select
                            value={form.vehicleTypeId || undefined}
                            onValueChange={(value) => setForm({ ...form, vehicleTypeId: value })}
                        >
                            <SelectTrigger id="tarifa-vehiculo-type" className="w-full">
                                <SelectValue placeholder="Selecciona un tipo de vehículo" />
                            </SelectTrigger>
                            <SelectContent>
                                {vehicleTypes.data?.map((vehicleType) => (
                                    <SelectItem key={vehicleType.id} value={vehicleType.id}>
                                        {vehicleType.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="tarifa-vehiculo-value">Valor por viaje</Label>
                        <CurrencyInput
                            id="tarifa-vehiculo-value"
                            required
                            value={form.value}
                            onValueChange={(value) => setForm({ ...form, value: value ?? 0 })}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="tarifa-vehiculo-increase">Incremento anual (%)</Label>
                        <Input
                            id="tarifa-vehiculo-increase"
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
                        <Label htmlFor="tarifa-vehiculo-status">Estado</Label>
                        <Select
                            value={form.status}
                            onValueChange={(value) =>
                                setForm({ ...form, status: value as CreateTarifaVehiculo['status'] })
                            }
                        >
                            <SelectTrigger id="tarifa-vehiculo-status" className="w-full">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="ACTIVA">Activa</SelectItem>
                                <SelectItem value="INACTIVA">Inactiva</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="tarifa-vehiculo-expires">Fecha de vencimiento</Label>
                        <DatePicker
                            id="tarifa-vehiculo-expires"
                            value={form.expiresAt}
                            onChange={(value) => setForm({ ...form, expiresAt: value })}
                            placeholder="Sin vencimiento"
                        />
                    </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending || !isOnline || !canSubmit}>
                        {save.isPending ? 'Guardando…' : 'Guardar'}
                    </Button>
                </div>
            </form>
        </>
    );
}
