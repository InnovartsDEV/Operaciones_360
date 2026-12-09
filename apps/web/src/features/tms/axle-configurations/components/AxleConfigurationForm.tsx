import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createAxleConfigurationSchema } from '@repo/shared';
import type { AxleConfiguration } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { axleConfigurationsQueryKey, useVehicleTypeParameters } from '../../../../lib/axle-configurations';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

type FormState = {
    vehicleTypeId: string;
    designacion: string;
    numeroEjes: string;
    pesoMaximoKg: string;
    toleranciaPositivaPct: string;
};

function toNumberString(value: number | null | undefined): string {
    return value === null || value === undefined ? '' : String(value);
}

function initialState(config?: AxleConfiguration, defaultVehicleTypeId?: string): FormState {
    return {
        vehicleTypeId: config?.vehicleTypeId ?? defaultVehicleTypeId ?? '',
        designacion: config?.designacion ?? '',
        numeroEjes: toNumberString(config?.numeroEjes),
        pesoMaximoKg: toNumberString(config?.pesoMaximoKg),
        toleranciaPositivaPct: toNumberString(config?.toleranciaPositivaPct),
    };
}

function blankToUndefined(value: string): string | undefined {
    return value.trim() === '' ? undefined : value;
}

export function AxleConfigurationForm({
    axleConfiguration,
    defaultVehicleTypeId,
    onDone,
}: {
    axleConfiguration?: AxleConfiguration;
    defaultVehicleTypeId?: string;
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const { data: vehicleTypes } = useVehicleTypeParameters();
    const [form, setForm] = useState<FormState>(() => initialState(axleConfiguration, defaultVehicleTypeId));
    const [errors, setErrors] = useState<Record<string, string>>({});

    const save = useMutation({
        mutationFn: async (payload: unknown) => {
            if (axleConfiguration) {
                return apiClient.patch<AxleConfiguration>(`/api/axle-configurations/${axleConfiguration.id}`, payload);
            }
            return apiClient.post<AxleConfiguration>('/api/axle-configurations', payload);
        },
        onSuccess: async () => {
            toast.success(axleConfiguration ? 'Configuración de ejes actualizada.' : 'Configuración de ejes creada.');
            await queryClient.invalidateQueries({ queryKey: axleConfigurationsQueryKey });
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        const parsed = createAxleConfigurationSchema.safeParse({
            vehicleTypeId: form.vehicleTypeId,
            designacion: form.designacion,
            numeroEjes: blankToUndefined(form.numeroEjes),
            pesoMaximoKg: blankToUndefined(form.pesoMaximoKg),
            toleranciaPositivaPct: blankToUndefined(form.toleranciaPositivaPct),
            active: axleConfiguration?.active ?? true,
        });
        if (!parsed.success) {
            const next: Record<string, string> = {};
            for (const issue of parsed.error.issues) {
                const path = issue.path.join('.');
                if (!(path in next)) {
                    next[path] =
                        issue.code === 'invalid_type' || path === 'vehicleTypeId' ? 'Completa este campo.' : issue.message;
                }
            }
            setErrors(next);
            return;
        }
        setErrors({});
        save.mutate(parsed.data);
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>
                    {axleConfiguration ? 'Editar configuración de ejes' : 'Crear configuración de ejes'}
                </DialogTitle>
                <DialogDescription>
                    {axleConfiguration
                        ? 'Modifica los datos de la configuración de ejes.'
                        : 'Completa los datos para crear una configuración de ejes.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
                <div className="flex flex-col gap-4">
                    {save.error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(save.error as ApiError).message ?? 'No se pudo guardar la configuración de ejes.'}
                            </AlertDescription>
                        </Alert>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="axle-vehicle-type">Tipo de vehículo</Label>
                            <Select
                                value={form.vehicleTypeId}
                                onValueChange={(value) => setForm({ ...form, vehicleTypeId: value })}
                            >
                                <SelectTrigger
                                    id="axle-vehicle-type"
                                    className="w-full"
                                    aria-invalid={!!errors.vehicleTypeId}
                                >
                                    <SelectValue placeholder="Selecciona un tipo de vehículo" />
                                </SelectTrigger>
                                <SelectContent>
                                    {vehicleTypes?.map((type) => (
                                        <SelectItem key={type.id} value={type.id}>
                                            {type.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {errors.vehicleTypeId && <p className="text-sm text-destructive">{errors.vehicleTypeId}</p>}
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="axle-designacion">Designación</Label>
                            <Input
                                id="axle-designacion"
                                value={form.designacion}
                                aria-invalid={!!errors.designacion}
                                onChange={(e) => setForm({ ...form, designacion: e.target.value })}
                            />
                            {errors.designacion && <p className="text-sm text-destructive">{errors.designacion}</p>}
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="axle-numero-ejes">Número de ejes</Label>
                            <Input
                                id="axle-numero-ejes"
                                type="number"
                                inputMode="numeric"
                                min="1"
                                step="1"
                                value={form.numeroEjes}
                                aria-invalid={!!errors.numeroEjes}
                                onChange={(e) => setForm({ ...form, numeroEjes: e.target.value })}
                            />
                            {errors.numeroEjes && <p className="text-sm text-destructive">{errors.numeroEjes}</p>}
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="axle-peso">Peso máximo (kg)</Label>
                            <Input
                                id="axle-peso"
                                type="number"
                                inputMode="decimal"
                                min="0"
                                step="any"
                                value={form.pesoMaximoKg}
                                aria-invalid={!!errors.pesoMaximoKg}
                                onChange={(e) => setForm({ ...form, pesoMaximoKg: e.target.value })}
                            />
                            {errors.pesoMaximoKg && <p className="text-sm text-destructive">{errors.pesoMaximoKg}</p>}
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="axle-tolerancia">Tolerancia positiva (%)</Label>
                            <Input
                                id="axle-tolerancia"
                                type="number"
                                inputMode="decimal"
                                min="0"
                                max="100"
                                step="any"
                                value={form.toleranciaPositivaPct}
                                aria-invalid={!!errors.toleranciaPositivaPct}
                                onChange={(e) => setForm({ ...form, toleranciaPositivaPct: e.target.value })}
                            />
                            {errors.toleranciaPositivaPct && (
                                <p className="text-sm text-destructive">{errors.toleranciaPositivaPct}</p>
                            )}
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
