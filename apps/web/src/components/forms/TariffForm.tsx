import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateTariff, Tariff, TreatmentWithWasteTypeIds } from '@repo/shared';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { AlertCircle, LandPlot } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import { useParametersForType } from '../../lib/waste-request-catalogs';
import { useDisposalSiteByWasteType } from '../../lib/disposal-sites';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { CurrencyInput } from '../CurrencyInput';
import { DatePicker } from '../ui/date-picker';
import { Label } from '../ui/label';
import { Alert, AlertDescription } from '../ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { treatmentsQueryKey } from './TreatmentForm';
import { useOnlineStatus } from '../../hooks/use-online-status';

export const tariffsQueryKey = ['tariffs'] as const;

const emptyForm: CreateTariff = {
    name: '',
    value: 0,
    annualIncreasePercent: 0,
    status: 'ACTIVA',
    expiresAt: null,
    vehicleTypeId: null,
    wasteTypeId: null,
    tratamientoId: null,
};

function toForm(tariff: Tariff): CreateTariff {
    return {
        name: tariff.name,
        value: tariff.value,
        annualIncreasePercent: tariff.annualIncreasePercent,
        status: tariff.status === 'VENCIDA' ? 'ACTIVA' : tariff.status,
        expiresAt: tariff.expiresAt ? tariff.expiresAt.slice(0, 10) : null,
        vehicleTypeId: tariff.vehicleTypeId,
        wasteTypeId: tariff.wasteTypeId,
        tratamientoId: tariff.tratamientoId,
    };
}

export function TariffForm({ tariff, onDone }: { tariff?: Tariff; onDone: () => void }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<CreateTariff>(tariff ? toForm(tariff) : emptyForm);

    const vehicleTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType);
    const wasteTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.wasteType);
    const treatments = useQuery({
        queryKey: treatmentsQueryKey,
        queryFn: () => apiClient.get<TreatmentWithWasteTypeIds[]>('/api/treatments'),
    });
    const { map: disposalSiteByWasteType } = useDisposalSiteByWasteType();
    const disposalSite = form.wasteTypeId ? disposalSiteByWasteType.get(form.wasteTypeId) : undefined;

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
                        <CurrencyInput
                            id="tariff-value"
                            required
                            value={form.value}
                            onValueChange={(value) => setForm({ ...form, value: value ?? 0 })}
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
                        <DatePicker
                            id="tariff-expires"
                            value={form.expiresAt}
                            onChange={(value) => setForm({ ...form, expiresAt: value })}
                            placeholder="Sin vencimiento"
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
                    <div className="grid gap-2 sm:col-span-2">
                        <Label htmlFor="tariff-waste-type">Tipo de residuo</Label>
                        <Select
                            value={form.wasteTypeId ?? '__none__'}
                            onValueChange={(value) =>
                                setForm({ ...form, wasteTypeId: value === '__none__' ? null : value })
                            }
                        >
                            <SelectTrigger id="tariff-waste-type" className="w-full">
                                <SelectValue placeholder="Todos los tipos de residuo" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="__none__">Todos los tipos de residuo</SelectItem>
                                {wasteTypes.data?.map((parameter) => (
                                    <SelectItem key={parameter.id} value={parameter.id}>
                                        {parameter.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">
                            Si se define, la tarifa solo aparece en el formulario al seleccionar este
                            tipo de residuo. Sin tipo asociado, aplica a todos.
                        </p>
                    </div>
                    <div className="grid gap-2 sm:col-span-2">
                        <Label>Celda de disposición</Label>
                        <div className="flex items-center gap-2 rounded-md border border-input bg-muted/40 px-3 py-2 text-sm">
                            <LandPlot className="size-4 shrink-0 text-muted-foreground" />
                            <span className={disposalSite ? 'text-foreground' : 'text-muted-foreground'}>
                                {!form.wasteTypeId
                                    ? 'Selecciona un tipo de residuo para ver su celda.'
                                    : disposalSite
                                      ? `${disposalSite.name}${disposalSite.active === false ? ' (inactiva)' : ''}`
                                      : 'Sin celda parametrizada para este tipo de residuo.'}
                            </span>
                        </div>
                    </div>
                    <div className="grid gap-2 sm:col-span-2">
                        <Label htmlFor="tariff-treatment">Tratamiento</Label>
                        <Select
                            value={form.tratamientoId ?? '__none__'}
                            onValueChange={(value) =>
                                setForm({
                                    ...form,
                                    tratamientoId: value === '__none__' ? null : value,
                                })
                            }
                        >
                            <SelectTrigger id="tariff-treatment" className="w-full">
                                <SelectValue placeholder="Todos los tratamientos" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="__none__">Todos los tratamientos</SelectItem>
                                {treatments.data?.map((treatment) => (
                                    <SelectItem key={treatment.id} value={treatment.id}>
                                        {treatment.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">
                            Si se define, la tarifa solo se ofrece en el formulario al seleccionar
                            este tratamiento. Sin tratamiento asociado, no aparece al elegir uno.
                        </p>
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
