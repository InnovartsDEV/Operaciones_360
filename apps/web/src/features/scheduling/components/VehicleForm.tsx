import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateVehicle, Vehicle } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '@/lib/api-client';
import { useParametersForType, WASTE_REQUEST_CATALOG_CODES } from '@/lib/waste-request-catalogs';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { schedulingKeys } from '../api/query-keys';
import { useOnlineStatus } from '../../../hooks/use-online-status';

const emptyForm: CreateVehicle = { plate: '', name: '', vehicleTypeId: null, requiresWeighing: true };

export function VehicleForm({ vehicle, onDone }: { vehicle?: Vehicle; onDone: () => void }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<CreateVehicle>(
        vehicle
            ? {
                  plate: vehicle.plate,
                  name: vehicle.name ?? '',
                  vehicleTypeId: vehicle.vehicleTypeId,
                  requiresWeighing: vehicle.requiresWeighing,
              }
            : emptyForm,
    );
    const vehicleTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType);

    const save = useMutation({
        mutationFn: async () => {
            if (vehicle) {
                return apiClient.patch<Vehicle>(`/api/vehicles/${vehicle.id}`, form);
            }
            return apiClient.post<Vehicle>('/api/vehicles', form);
        },
        onSuccess: async () => {
            toast.success(vehicle ? 'Vehículo actualizado.' : 'Vehículo creado.');
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.vehicles() });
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
                <DialogTitle>{vehicle ? 'Editar vehículo' : 'Crear vehículo'}</DialogTitle>
                <DialogDescription>
                    {vehicle
                        ? 'Modifica los datos del vehículo.'
                        : 'Completa los datos para registrar un vehículo.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-4">
                    {save.error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(save.error as ApiError).message ?? 'No se pudo guardar el vehículo.'}
                            </AlertDescription>
                        </Alert>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="vehicle-plate">Placa</Label>
                            <Input
                                id="vehicle-plate"
                                required
                                value={form.plate}
                                onChange={(e) => setForm({ ...form, plate: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="vehicle-name">Nombre</Label>
                            <Input
                                id="vehicle-name"
                                value={form.name ?? ''}
                                onChange={(e) => setForm({ ...form, name: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="vehicle-type">Tipo de vehículo</Label>
                            <Select
                                value={form.vehicleTypeId ?? '__none__'}
                                onValueChange={(value) =>
                                    setForm({ ...form, vehicleTypeId: value === '__none__' ? null : value })
                                }
                            >
                                <SelectTrigger id="vehicle-type" className="w-full">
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
                        <label
                            htmlFor="vehicle-requires-weighing"
                            className="flex cursor-pointer items-center gap-2 sm:col-span-2"
                        >
                            <Checkbox
                                id="vehicle-requires-weighing"
                                checked={form.requiresWeighing}
                                onCheckedChange={(checked) =>
                                    setForm({ ...form, requiresWeighing: checked === true })
                                }
                            />
                            <span className="text-sm text-foreground">
                                Requiere pasar por báscula al finalizar sus servicios
                            </span>
                        </label>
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
