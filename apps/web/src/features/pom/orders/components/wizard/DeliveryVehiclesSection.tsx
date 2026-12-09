import { useState } from 'react';
import type { ClientFleetVehicle } from '@repo/shared';
import { AlertCircle, Plus, Truck } from 'lucide-react';
import { Alert, AlertDescription } from '../../../../../components/ui/alert';
import { Button } from '../../../../../components/ui/button';
import { Checkbox } from '../../../../../components/ui/checkbox';
import { DatePicker } from '../../../../../components/ui/date-picker';
import { Dialog, DialogContent } from '../../../../../components/ui/dialog';
import { Label } from '../../../../../components/ui/label';
import { RadioGroup, RadioGroupItem } from '../../../../../components/ui/radio-group';
import { Skeleton } from '../../../../../components/ui/skeleton';
import { ClientVehicleForm } from '../../../../../components/client-fleet/ClientVehicleForm';
import { useClientFleetCatalogs, useClientFleetVehicles } from '../../../../../components/client-fleet/client-fleet-api';
import { todayInBogota } from '../../../../../lib/date-only';
import { WizardSection } from './WizardSection';
import type { StepProps } from './types';

export type ClientFleetSource = {
    basePath: string;
    catalogsPath: string;
};

export function DeliveryVehiclesSection({
    form,
    setForm,
    fleet,
    wasteEnabled = true,
}: Pick<StepProps, 'form' | 'setForm'> & { fleet: ClientFleetSource; wasteEnabled?: boolean }) {
    const vehicles = useClientFleetVehicles(fleet.basePath);
    const catalogs = useClientFleetCatalogs(fleet.catalogsPath);
    const [creating, setCreating] = useState(false);

    const delivery = form.delivery ?? null;
    const selectedIds = delivery?.vehicleIds ?? [];
    const principalId = delivery?.principalVehicleId ?? '';
    const activeVehicles = (vehicles.data ?? []).filter((vehicle) => vehicle.isActive);

    function update(vehicleIds: string[], principalVehicleId: string, estimatedDate = delivery?.estimatedDate ?? null) {
        setForm({
            ...form,
            delivery:
                vehicleIds.length === 0
                    ? null
                    : {
                          vehicleIds,
                          principalVehicleId: vehicleIds.includes(principalVehicleId)
                              ? principalVehicleId
                              : vehicleIds[0],
                          estimatedDate,
                      },
        });
    }

    function toggle(vehicle: ClientFleetVehicle, checked: boolean) {
        const next = checked
            ? [...selectedIds, vehicle.id]
            : selectedIds.filter((id) => id !== vehicle.id);
        update(next, principalId);
    }

    function handleCreated(saved?: ClientFleetVehicle) {
        setCreating(false);
        if (saved) update([...selectedIds, saved.id], principalId || saved.id);
    }

    return (
        <WizardSection
            title={wasteEnabled ? 'Entrega en planta' : 'Entrega con flota propia'}
            hint={
                wasteEnabled
                    ? 'Elige los vehículos de tu flota con los que llevarás los residuos a planta y marca el principal.'
                    : 'Elige los vehículos de tu flota con los que llevarás la carga y marca el principal.'
            }
            actions={
                <Button type="button" size="sm" variant="outline" onClick={() => setCreating(true)}>
                    <Plus />
                    Nuevo vehículo
                </Button>
            }
        >
            {vehicles.isPending ? (
                <Skeleton className="h-20 w-full" />
            ) : vehicles.error ? (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>No se pudo cargar la flota del cliente.</AlertDescription>
                </Alert>
            ) : activeVehicles.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
                    El cliente aún no tiene vehículos activos. Crea uno con el botón Nuevo vehículo.
                </p>
            ) : (
                <RadioGroup
                    value={principalId}
                    onValueChange={(value) => update(selectedIds, value)}
                    className="gap-2"
                >
                    {activeVehicles.map((vehicle) => {
                        const checked = selectedIds.includes(vehicle.id);
                        return (
                            <div
                                key={vehicle.id}
                                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3"
                            >
                                <label
                                    htmlFor={`wrw-delivery-vehicle-${vehicle.id}`}
                                    className="flex min-w-0 cursor-pointer items-center gap-3"
                                >
                                    <Checkbox
                                        id={`wrw-delivery-vehicle-${vehicle.id}`}
                                        checked={checked}
                                        onCheckedChange={(value) => toggle(vehicle, value === true)}
                                    />
                                    <Truck className="size-4 shrink-0 text-muted-foreground" />
                                    <span className="flex min-w-0 flex-col">
                                        <span className="font-mono text-sm font-medium text-foreground">
                                            {vehicle.plate}
                                        </span>
                                        <span className="truncate text-xs text-muted-foreground">
                                            {[vehicle.name, vehicle.vehicleTypeName].filter(Boolean).join(' · ') ||
                                                'Sin descripción'}
                                        </span>
                                    </span>
                                </label>
                                {checked && (
                                    <label
                                        htmlFor={`wrw-delivery-principal-${vehicle.id}`}
                                        className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground"
                                    >
                                        <RadioGroupItem
                                            id={`wrw-delivery-principal-${vehicle.id}`}
                                            value={vehicle.id}
                                        />
                                        Principal
                                    </label>
                                )}
                            </div>
                        );
                    })}
                </RadioGroup>
            )}
            {selectedIds.length > 0 && (
                <div className="grid gap-2 sm:max-w-xs">
                    <Label htmlFor="wrw-delivery-date">Fecha estimada de entrega (opcional)</Label>
                    <DatePicker
                        id="wrw-delivery-date"
                        value={delivery?.estimatedDate ?? null}
                        onChange={(value) => update(selectedIds, principalId, value)}
                        minDate={todayInBogota()}
                    />
                </div>
            )}
            <Dialog open={creating} onOpenChange={setCreating}>
                <DialogContent className="sm:max-w-lg">
                    <ClientVehicleForm
                        basePath={fleet.basePath}
                        catalogs={catalogs.data}
                        onDone={handleCreated}
                    />
                </DialogContent>
            </Dialog>
        </WizardSection>
    );
}
