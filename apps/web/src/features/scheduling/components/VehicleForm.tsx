import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    formatWeightInput,
    parseWeightInput,
    USAGE_UNIT_LABELS,
    USAGE_UNITS,
    VEHICLE_IDENTIFIER_REQUIRED_MESSAGE,
    VEHICLE_TARE_REQUIRED_MESSAGE,
    type CreateVehicle,
    type FleetSettings,
    type UsageUnit,
    type Vehicle,
} from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '@/lib/api-client';
import {
    formatAxleConfigurationLabel,
    useActiveAxleConfigurations,
    useVehicleTypeParameters,
} from '@/lib/axle-configurations';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { schedulingKeys } from '../api/query-keys';
import { useFleetSettings } from '../api/hooks';
import { useOnlineStatus } from '../../../hooks/use-online-status';
import { cn } from '@/lib/utils';

type VehicleFormState = Omit<CreateVehicle, 'axleConfigurationId' | 'plate' | 'internalCode' | 'usageUnit'> & {
    axleConfigurationId: string;
    plate: string;
    internalCode: string;
    usageUnit: UsageUnit;
};

const STRICT_SETTINGS: FleetSettings = {
    requiresPlate: true,
    requiresAxleConfiguration: true,
    requiresTareWeight: true,
};

const emptyForm: VehicleFormState = {
    plate: '',
    internalCode: '',
    usageUnit: 'KILOMETERS',
    name: '',
    vehicleTypeId: null,
    axleConfigurationId: '',
    requiresExitWeighing: true,
    tareWeight: null,
    codigoRunt: '',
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
    const [form, setForm] = useState<VehicleFormState>(
        vehicle
            ? {
                  plate: vehicle.plate ?? '',
                  internalCode: vehicle.internalCode ?? '',
                  usageUnit: vehicle.usageUnit ?? 'KILOMETERS',
                  name: vehicle.name ?? '',
                  vehicleTypeId: vehicle.vehicleTypeId,
                  axleConfigurationId: vehicle.axleConfigurationId ?? '',
                  requiresExitWeighing: vehicle.requiresExitWeighing,
                  tareWeight: vehicle.tareWeight,
                  codigoRunt: vehicle.codigoRunt ?? '',
              }
            : emptyForm,
    );
    const [tareInput, setTareInput] = useState(() => tareToInput(vehicle?.tareWeight));
    const [submitted, setSubmitted] = useState(false);
    const settings = useFleetSettings().data ?? STRICT_SETTINGS;
    const typeList = useVehicleTypeParameters().data;
    const activeConfigs = useActiveAxleConfigurations(form.vehicleTypeId ?? undefined, {
        enabled: !!form.vehicleTypeId,
    });
    const currentConfig =
        vehicle?.axleConfiguration && vehicle.axleConfiguration.id === form.axleConfigurationId
            ? vehicle.axleConfiguration
            : null;
    const baseOptions = form.vehicleTypeId ? (activeConfigs.data?.items ?? []) : [];
    const axleOptions =
        currentConfig && !baseOptions.some((axle) => axle.id === currentConfig.id)
            ? [...baseOptions, currentConfig]
            : baseOptions;
    const axleError = !settings.requiresAxleConfiguration
        ? null
        : !form.vehicleTypeId
          ? 'Selecciona un tipo de vehículo.'
          : !form.axleConfigurationId
            ? 'Selecciona una configuración de ejes.'
            : null;
    const plate = form.plate.trim() || null;
    const internalCode = form.internalCode.trim() || null;
    const identifierError =
        settings.requiresPlate && !plate
            ? 'La placa es obligatoria.'
            : !plate && !internalCode
              ? VEHICLE_IDENTIFIER_REQUIRED_MESSAGE
              : null;

    function selectType(value: string) {
        setForm({ ...form, vehicleTypeId: value, axleConfigurationId: '' });
    }
    const singleConfigId =
        form.vehicleTypeId && !form.axleConfigurationId && axleOptions.length === 1 && activeConfigs.isSuccess
            ? axleOptions[0].id
            : null;
    if (singleConfigId) setForm({ ...form, axleConfigurationId: singleConfigId });

    const tareWeight = parseWeightInput(tareInput);
    const tareError =
        tareInput.trim() && (tareWeight === null || tareWeight <= 0)
            ? 'Ingresa una tara válida mayor que 0.'
            : tareWeight === null && settings.requiresTareWeight
              ? VEHICLE_TARE_REQUIRED_MESSAGE
              : null;

    const runt = form.codigoRunt?.trim() || null;

    const save = useMutation({
        mutationFn: async () => {
            const body = {
                ...form,
                plate,
                internalCode,
                axleConfigurationId: form.axleConfigurationId || null,
                tareWeight,
                codigoRunt: runt,
            };
            if (vehicle) {
                return apiClient.patch<Vehicle>(`/api/vehicles/${vehicle.id}`, body);
            }
            return apiClient.post<Vehicle>('/api/vehicles', body);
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
        if (tareError || axleError || identifierError) return;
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
                            <Label htmlFor="vehicle-plate">
                                Placa{settings.requiresPlate && <span className="text-destructive"> *</span>}
                            </Label>
                            <Input
                                id="vehicle-plate"
                                required={settings.requiresPlate}
                                value={form.plate}
                                aria-invalid={submitted && !!identifierError}
                                onChange={(e) => setForm({ ...form, plate: e.target.value })}
                            />
                            {submitted && identifierError && (
                                <p className="text-xs text-destructive">{identifierError}</p>
                            )}
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="vehicle-internal-code">Código interno</Label>
                            <Input
                                id="vehicle-internal-code"
                                value={form.internalCode}
                                placeholder={settings.requiresPlate ? undefined : 'Para equipos sin placa'}
                                onChange={(e) => setForm({ ...form, internalCode: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="vehicle-usage-unit">Uso medido en</Label>
                            <Select
                                value={form.usageUnit}
                                onValueChange={(value) => setForm({ ...form, usageUnit: value as UsageUnit })}
                            >
                                <SelectTrigger id="vehicle-usage-unit" className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {USAGE_UNITS.map((unit) => (
                                        <SelectItem key={unit} value={unit}>
                                            {USAGE_UNIT_LABELS[unit]}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="vehicle-name">Nombre</Label>
                            <Input
                                id="vehicle-name"
                                value={form.name ?? ''}
                                onChange={(e) => setForm({ ...form, name: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="vehicle-type">
                                Tipo de vehículo
                                {settings.requiresAxleConfiguration && <span className="text-destructive"> *</span>}
                            </Label>
                            <Select value={form.vehicleTypeId ?? ''} onValueChange={selectType}>
                                <SelectTrigger
                                    id="vehicle-type"
                                    className="w-full"
                                    aria-invalid={submitted && settings.requiresAxleConfiguration && !form.vehicleTypeId}
                                >
                                    <SelectValue placeholder="Selecciona un tipo" />
                                </SelectTrigger>
                                <SelectContent>
                                    {typeList?.map((type) => (
                                        <SelectItem key={type.id} value={type.id}>
                                            {type.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="vehicle-axle">
                                Configuración de ejes
                                {settings.requiresAxleConfiguration && <span className="text-destructive"> *</span>}
                            </Label>
                            <Select
                                value={form.axleConfigurationId}
                                disabled={!form.vehicleTypeId}
                                onValueChange={(value) => setForm({ ...form, axleConfigurationId: value })}
                            >
                                <SelectTrigger id="vehicle-axle" className="w-full" aria-invalid={submitted && !!axleError}>
                                    <SelectValue
                                        placeholder={form.vehicleTypeId ? 'Selecciona una configuración' : 'Elige primero el tipo'}
                                    />
                                </SelectTrigger>
                                <SelectContent>
                                    {axleOptions.map((axle) => (
                                        <SelectItem key={axle.id} value={axle.id}>
                                            {formatAxleConfigurationLabel(axle)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {submitted && axleError && <p className="text-xs text-destructive">{axleError}</p>}
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="vehicle-runt">Código RUNT</Label>
                            <Input
                                id="vehicle-runt"
                                value={form.codigoRunt ?? ''}
                                onChange={(e) => setForm({ ...form, codigoRunt: e.target.value })}
                            />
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
                                Tara (kg){settings.requiresTareWeight && <span className="text-destructive"> *</span>}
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
                                      ? 'Peso del vehículo vacío. Obligatoria; el peso neto se calcula con el pesaje de salida.'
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
