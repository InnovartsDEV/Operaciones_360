import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    formatWeightInput,
    parseWeightInput,
    VEHICLE_TARE_REQUIRED_MESSAGE,
    type CreateVehicle,
    type Vehicle,
} from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '@/lib/api-client';
import { useParametersForType, WASTE_REQUEST_CATALOG_CODES } from '@/lib/waste-request-catalogs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { schedulingKeys } from '../api/query-keys';
import { useOnlineStatus } from '../../../hooks/use-online-status';
import { cn } from '@/lib/utils';

const emptyForm: CreateVehicle = {
    plate: '',
    name: '',
    vehicleTypeId: null,
    requiresExitWeighing: true,
    tareWeight: null,
};

const EXIT_WEIGHING_OPTIONS = [
    {
        value: 'si',
        label: 'Sí',
        hint: 'Pesaje de entrada y de salida en báscula. Peso neto = entrada − salida.',
    },
    {
        value: 'no',
        label: 'No',
        hint: 'Solo pesaje de entrada. Peso neto = entrada − tara del vehículo.',
    },
] as const;

function tareToInput(tare: number | null | undefined): string {
    return tare == null ? '' : formatWeightInput(String(tare).replace('.', ','));
}

export function VehicleForm({ vehicle, onDone }: { vehicle?: Vehicle; onDone: () => void }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<CreateVehicle>(
        vehicle
            ? {
                  plate: vehicle.plate,
                  name: vehicle.name ?? '',
                  vehicleTypeId: vehicle.vehicleTypeId,
                  requiresExitWeighing: vehicle.requiresExitWeighing,
                  tareWeight: vehicle.tareWeight,
              }
            : emptyForm,
    );
    const [tareInput, setTareInput] = useState(() => tareToInput(vehicle?.tareWeight));
    const [submitted, setSubmitted] = useState(false);
    const vehicleTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType);
    const tareWeight = parseWeightInput(tareInput);
    const tareError =
        tareInput.trim() && (tareWeight === null || tareWeight <= 0)
            ? 'Ingresa una tara válida mayor que 0.'
            : !form.requiresExitWeighing && tareWeight === null
              ? VEHICLE_TARE_REQUIRED_MESSAGE
              : null;

    const save = useMutation({
        mutationFn: async () => {
            if (vehicle) {
                return apiClient.patch<Vehicle>(`/api/vehicles/${vehicle.id}`, { ...form, tareWeight });
            }
            return apiClient.post<Vehicle>('/api/vehicles', { ...form, tareWeight });
        },
        onSuccess: async () => {
            toast.success(vehicle ? 'Vehículo actualizado.' : 'Vehículo creado.');
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.vehicles() });
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setSubmitted(true);
        if (tareError) return;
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
                        <fieldset className="grid gap-2 sm:col-span-2">
                            <legend className="mb-2 text-sm font-medium">¿Requiere pesaje de salida en báscula?</legend>
                            <RadioGroup
                                value={form.requiresExitWeighing ? 'si' : 'no'}
                                onValueChange={(value) => setForm({ ...form, requiresExitWeighing: value === 'si' })}
                                className="grid gap-2 sm:grid-cols-2"
                            >
                                {EXIT_WEIGHING_OPTIONS.map((option) => {
                                    const id = `vehicle-exit-weighing-${option.value}`;
                                    const selected = (option.value === 'si') === form.requiresExitWeighing;
                                    return (
                                        <Label
                                            key={option.value}
                                            htmlFor={id}
                                            className={cn(
                                                'flex cursor-pointer items-start gap-3 rounded-lg border p-3 font-normal transition-colors',
                                                selected ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/40',
                                            )}
                                        >
                                            <RadioGroupItem id={id} value={option.value} className="mt-0.5" />
                                            <span className="flex flex-col gap-1">
                                                <span className="text-sm font-medium">{option.label}</span>
                                                <span className="text-xs text-muted-foreground">{option.hint}</span>
                                            </span>
                                        </Label>
                                    );
                                })}
                            </RadioGroup>
                        </fieldset>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="vehicle-tare">
                                Tara (kg){!form.requiresExitWeighing && <span className="text-destructive"> *</span>}
                            </Label>
                            <Input
                                id="vehicle-tare"
                                inputMode="decimal"
                                placeholder="Ej. 12.340"
                                value={tareInput}
                                aria-invalid={submitted && !!tareError}
                                aria-describedby="vehicle-tare-hint"
                                onChange={(e) => setTareInput(formatWeightInput(e.target.value))}
                            />
                            <p
                                id="vehicle-tare-hint"
                                className={cn('text-xs', submitted && tareError ? 'text-destructive' : 'text-muted-foreground')}
                            >
                                {submitted && tareError
                                    ? tareError
                                    : form.requiresExitWeighing
                                      ? 'Opcional. Solo se usa cuando el vehículo no requiere pesaje de salida.'
                                      : 'Peso del vehículo vacío. Se usa para calcular el peso neto.'}
                            </p>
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
