import { sanitizePlate } from '@/lib/input-masks';
import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    formatWeightInput,
    parseWeightInput,
    type ClientFleetVehicle,
} from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '@/lib/api-client';
import { formatAxleConfigurationLabel } from '@/lib/axle-configurations';
import { useHasModule } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useOnlineStatus } from '../../hooks/use-online-status';
import { clientFleetKeys, type ClientFleetCatalogs } from './client-fleet-api';
import { OnlineButton } from '@/components/OnlineButton';

const NO_TYPE = '__none__';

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

export function ClientVehicleForm({
    basePath,
    vehicle,
    catalogs,
    onDone,
    internal = false,
}: {
    basePath: string;
    internal?: boolean;
    vehicle?: ClientFleetVehicle;
    catalogs: ClientFleetCatalogs | undefined;
    onDone: (vehicle?: ClientFleetVehicle) => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [plate, setPlate] = useState(vehicle?.plate ?? '');
    const [name, setName] = useState(vehicle?.name ?? '');
    const [vehicleTypeId, setVehicleTypeId] = useState<string>(vehicle?.vehicleTypeId ?? NO_TYPE);
    const [axleConfigurationId, setAxleConfigurationId] = useState(vehicle?.axleConfigurationId ?? '');
    const [codigoRunt, setCodigoRunt] = useState(vehicle?.codigoRunt ?? '');
    const [requiresExitWeighing, setRequiresExitWeighing] = useState(vehicle?.requiresExitWeighing ?? true);
    const [tareInput, setTareInput] = useState(() => tareToInput(vehicle?.tareWeight));
    const [submitted, setSubmitted] = useState(false);

    const weighingEnabled = useHasModule('WEIGHING', internal);
    const hasType = vehicleTypeId !== NO_TYPE;
    const axleOptions = hasType
        ? (catalogs?.axleConfiguration ?? []).filter(
              (axle) => axle.vehicleTypeId === vehicleTypeId && (axle.active || axle.id === axleConfigurationId),
          )
        : [];

    const tareWeight = parseWeightInput(tareInput);
    const tareError =
        tareInput.trim() && (tareWeight === null || tareWeight <= 0)
            ? 'Ingresa una tara válida mayor que 0.'
            : null;
    const plateError = plate.trim() ? null : 'La placa es obligatoria.';

    const save = useMutation({
        mutationFn: async () => {
            const body = {
                plate: plate.trim(),
                vehicleTypeId: hasType ? vehicleTypeId : null,
                codigoRunt: codigoRunt.trim() || null,
                ...(internal
                    ? {
                          name: name.trim() || null,
                      }
                    : {}),
                ...(weighingEnabled
                    ? {
                          axleConfigurationId: hasType && axleConfigurationId ? axleConfigurationId : null,
                          requiresExitWeighing,
                          tareWeight,
                      }
                    : {}),
            };
            if (vehicle) {
                return apiClient.patch<ClientFleetVehicle>(`${basePath}/vehicles/${vehicle.id}`, body);
            }
            return apiClient.post<ClientFleetVehicle>(`${basePath}/vehicles`, body);
        },
        onSuccess: async (saved) => {
            toast.success(vehicle ? 'Vehículo actualizado.' : 'Vehículo creado.');
            await queryClient.invalidateQueries({ queryKey: clientFleetKeys.vehicles(basePath) });
            onDone(saved);
        },
    });

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        setSubmitted(true);
        if (plateError || (weighingEnabled && tareError)) return;
        save.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>{vehicle ? 'Editar vehículo' : 'Agregar vehículo'}</DialogTitle>
                <DialogDescription>
                    {vehicle
                        ? 'Modifica los datos del vehículo.'
                        : 'Registra un vehículo de tu flota para tus entregas en planta.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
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
                        <Label htmlFor="client-vehicle-plate">
                            Placa<span className="text-destructive"> *</span>
                        </Label>
                        <Input
                            id="client-vehicle-plate"
                            value={plate}
                            aria-invalid={submitted && !!plateError}
                            maxLength={6}
                            placeholder="ABC123"
                            onChange={(event) => setPlate(sanitizePlate(event.target.value))}
                        />
                        {submitted && plateError && <p className="text-xs text-destructive">{plateError}</p>}
                    </div>
                    {internal && (
                    <div className="grid gap-2">
                        <Label htmlFor="client-vehicle-name">Nombre</Label>
                        <Input
                            id="client-vehicle-name"
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                        />
                    </div>
                    )}
                    <div className="grid gap-2">
                        <Label htmlFor="client-vehicle-type">Tipo de vehículo</Label>
                        <Select
                            value={vehicleTypeId}
                            onValueChange={(value) => {
                                setVehicleTypeId(value);
                                setAxleConfigurationId('');
                            }}
                        >
                            <SelectTrigger id="client-vehicle-type" className="w-full">
                                <SelectValue placeholder="Sin especificar" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={NO_TYPE}>Sin especificar</SelectItem>
                                {catalogs?.vehicleType
                                    .filter((type) => type.active || type.id === vehicleTypeId)
                                    .map((type) => (
                                        <SelectItem key={type.id} value={type.id}>
                                            {type.name}
                                        </SelectItem>
                                    ))}
                            </SelectContent>
                        </Select>
                    </div>
                    {weighingEnabled && (
                    <div className="grid gap-2">
                        <Label htmlFor="client-vehicle-axle">Configuración de ejes</Label>
                        <Select
                            value={axleConfigurationId || undefined}
                            disabled={!hasType}
                            onValueChange={setAxleConfigurationId}
                        >
                            <SelectTrigger id="client-vehicle-axle" className="w-full">
                                <SelectValue
                                    placeholder={hasType ? 'Sin especificar' : 'Elige primero el tipo'}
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
                    </div>
                    )}
                    <div className={cn('grid gap-2', internal && 'sm:col-span-2')}>
                        <Label htmlFor="client-vehicle-runt">Código RUNT</Label>
                        <Input
                            id="client-vehicle-runt"
                            value={codigoRunt}
                            onChange={(event) => setCodigoRunt(event.target.value)}
                        />
                    </div>
                    {weighingEnabled && (
                    <>
                    <fieldset className="grid gap-2 sm:col-span-2">
                        <legend className="mb-2 text-sm font-medium">¿Requiere pesaje de salida?</legend>
                        <RadioGroup
                            value={requiresExitWeighing ? 'si' : 'no'}
                            onValueChange={(value) => setRequiresExitWeighing(value === 'si')}
                            className="grid gap-2 sm:grid-cols-2"
                        >
                            {EXIT_WEIGHING_OPTIONS.map((option) => {
                                const id = `client-vehicle-exit-weighing-${option.value}`;
                                const selected = (option.value === 'si') === requiresExitWeighing;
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
                        <Label htmlFor="client-vehicle-tare">
                            Peso del vehículo vacío (kg)
                        </Label>
                        <Input
                            id="client-vehicle-tare"
                            inputMode="decimal"
                            placeholder="Ej. 12.340"
                            value={tareInput}
                            aria-invalid={submitted && !!tareError}
                            aria-describedby="client-vehicle-tare-hint"
                            onChange={(event) => setTareInput(formatWeightInput(event.target.value))}
                        />
                        <p
                            id="client-vehicle-tare-hint"
                            className={cn('text-xs', submitted && tareError ? 'text-destructive' : 'text-muted-foreground')}
                        >
                            {submitted && tareError
                                ? tareError
                                : requiresExitWeighing
                                  ? 'Tara. Opcional: el peso neto se calcula con el pesaje de salida.'
                                  : 'Tara. Necesaria para calcular el peso neto en báscula.'}
                        </p>
                    </div>
                    </>
                    )}
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={() => onDone()}>
                        Cancelar
                    </Button>
                    <OnlineButton type="submit" disabled={save.isPending || !isOnline}>
                        {save.isPending ? 'Guardando…' : 'Guardar'}
                    </OnlineButton>
                </div>
            </form>
        </>
    );
}
