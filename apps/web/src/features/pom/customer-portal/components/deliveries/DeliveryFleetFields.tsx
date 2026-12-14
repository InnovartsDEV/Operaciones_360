import type { ClientDeliveryReference } from '@repo/shared';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ContractValidityBadge, WasteRequestStatusBadge } from '@/features/pom/orders/components/waste-request-status-badge';
import { useClientFleetDrivers, useClientFleetVehicles } from '../../../../../components/client-fleet/client-fleet-api';
import { usePortalTerms } from '../../lib/portal-terms';

export function DeliveryFleetFields({
    organizationId,
    vehicleId,
    driverId,
    onVehicleChange,
    onDriverChange,
    idPrefix,
    error,
}: {
    organizationId: string;
    vehicleId: string;
    driverId: string;
    onVehicleChange: (value: string) => void;
    onDriverChange: (value: string) => void;
    idPrefix: string;
    error?: { vehicleId?: string; driverId?: string };
}) {
    const basePath = `/api/customer-portal/organizations/${organizationId}/fleet`;
    const vehicles = useClientFleetVehicles(basePath);
    const drivers = useClientFleetDrivers(basePath);
    const activeVehicles = (vehicles.data ?? []).filter((vehicle) => vehicle.isActive);
    const activeDrivers = (drivers.data ?? []).filter((driver) => driver.isActive);

    return (
        <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
                <Label htmlFor={`${idPrefix}-vehicle`}>
                    Vehículo<span className="text-destructive"> *</span>
                </Label>
                <Select value={vehicleId || undefined} onValueChange={onVehicleChange}>
                    <SelectTrigger id={`${idPrefix}-vehicle`} className="w-full" aria-invalid={!!error?.vehicleId}>
                        <SelectValue placeholder={activeVehicles.length === 0 ? 'Sin vehículos activos' : 'Selecciona'} />
                    </SelectTrigger>
                    <SelectContent>
                        {activeVehicles.map((vehicle) => (
                            <SelectItem key={vehicle.id} value={vehicle.id}>
                                {vehicle.plate}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                {error?.vehicleId && <p className="text-xs text-destructive">{error.vehicleId}</p>}
            </div>
            <div className="grid gap-2">
                <Label htmlFor={`${idPrefix}-driver`}>
                    Conductor<span className="text-destructive"> *</span>
                </Label>
                <Select value={driverId || undefined} onValueChange={onDriverChange}>
                    <SelectTrigger id={`${idPrefix}-driver`} className="w-full" aria-invalid={!!error?.driverId}>
                        <SelectValue placeholder={activeDrivers.length === 0 ? 'Sin conductores activos' : 'Selecciona'} />
                    </SelectTrigger>
                    <SelectContent>
                        {activeDrivers.map((driver) => (
                            <SelectItem key={driver.id} value={driver.id}>
                                {driver.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                {error?.driverId && <p className="text-xs text-destructive">{error.driverId}</p>}
            </div>
        </div>
    );
}

export function ReferenceSelect({
    references,
    value,
    onChange,
    idPrefix,
    error,
}: {
    references: Pick<ClientDeliveryReference, 'wasteRequestId' | 'folio' | 'status' | 'workflowState' | 'contractStartDate' | 'contractEndDate'>[];
    value: string;
    onChange: (value: string) => void;
    idPrefix: string;
    error?: string;
}) {
    const terms = usePortalTerms();
    return (
        <div className="grid gap-2">
            <Label htmlFor={`${idPrefix}-reference`}>
                Solicitud asociada<span className="text-destructive"> *</span>
            </Label>
            <Select value={value || undefined} onValueChange={onChange}>
                <SelectTrigger id={`${idPrefix}-reference`} className="w-full" aria-invalid={!!error}>
                    <SelectValue placeholder="Selecciona la solicitud" />
                </SelectTrigger>
                <SelectContent>
                    {references.map((reference) => (
                        <SelectItem key={reference.wasteRequestId} value={reference.wasteRequestId}>
                            <span className="font-medium">{reference.folio}</span>
                            <WasteRequestStatusBadge order={reference} audience="client" />
                            <ContractValidityBadge endDate={reference.contractEndDate} />
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
            {error ? (
                <p className="text-xs text-destructive">{error}</p>
            ) : (
                <p className="text-xs text-muted-foreground">
                    La solicitud aceptada bajo la cual llevas estos {terms.items}.
                </p>
            )}
        </div>
    );
}
