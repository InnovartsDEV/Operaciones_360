import { useBusinessTerms } from '../../../../lib/business-terms';
import { sanitizeDigits } from '@/lib/input-masks';
import { clientContactEmail, type Client, type WasteRequest } from '@repo/shared';
import { Plus, Trash2 } from 'lucide-react';
import { useClientFleetDrivers } from '../../../../components/client-fleet/client-fleet-api';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '../../../../components/ui/select';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import {
    addMonthsToDateOnly,
    contractDateError,
    contractDurationError,
    emptyVehicleDraft,
    MAX_CONTRACT_MONTHS,
    splitDriverName,
    type ContractEdits,
    type ContractFormValues,
    type ContractVehicleDraft,
} from '../lib/quote-contract';

const UNIFIED_VEHICLE_FIELDS: { key: keyof ContractVehicleDraft; label: string }[] = [
    { key: 'nombres', label: 'Nombres' },
    { key: 'apellidos', label: 'Apellidos' },
    { key: 'identificacion', label: 'Identificación' },
    { key: 'plate', label: 'Placa' },
];

const LEGACY_VEHICLE_FIELDS: { key: keyof ContractVehicleDraft; label: string }[] = [
    { key: 'plate', label: 'Placa' },
    { key: 'vehicleType', label: 'Tipo de vehículo' },
    { key: 'driver', label: 'Conductor' },
    { key: 'driverDocument', label: 'Cédula del conductor' },
    { key: 'arl', label: 'ARL vigente' },
];

function missingClientFields(client: Client | undefined): string[] {
    if (!client) return [];
    return [
        !client.address?.trim() && 'dirección',
        !client.phone?.trim() && 'teléfono',
        !clientContactEmail(client) && 'correo electrónico',
    ].filter((label): label is string => !!label);
}

export function QuoteContractFields({
    wasteRequest,
    client,
    values,
    unifiedContract,
    onChange,
}: {
    wasteRequest: WasteRequest;
    client: Client | undefined;
    values: ContractFormValues;
    unifiedContract: boolean;
    onChange: (patch: ContractEdits) => void;
}) {
    const vehicleFields = unifiedContract ? UNIFIED_VEHICLE_FIELDS : LEGACY_VEHICLE_FIELDS;
    const terms = useBusinessTerms();
    const missing = missingClientFields(client);
    const dateError = contractDateError(values);
    const durationError = contractDurationError(values);
    const showVehicles = !wasteRequest.requiresTransport;
    const fixedVehicles = showVehicles && (wasteRequest.deliveryVehicles?.length ?? 0) > 0;
    const fleetDrivers = useClientFleetDrivers(
        `/api/clients/${wasteRequest.clientId}/fleet`,
        fixedVehicles,
    );
    const activeDrivers = (fleetDrivers.data ?? []).filter((driver) => driver.isActive);

    const updateVehicle = (index: number, patch: Partial<ContractVehicleDraft>) =>
        onChange({
            vehicles: values.vehicles.map((vehicle, i) =>
                i === index ? { ...vehicle, ...patch } : vehicle,
            ),
        });

    return (
        <div className="grid gap-3 rounded-lg border border-border p-3">
            <div className="grid gap-1">
                <Label>Datos del contrato</Label>
                <p className="text-xs text-muted-foreground">
                    {unifiedContract
                        ? wasteRequest.requiresTransport
                            ? 'Contrato unificado: se usa la dirección de recolección de la solicitud.'
                            : 'Contrato unificado de disposición final.'
                        : terms.wasteEnabled
                          ? wasteRequest.requiresTransport
                              ? 'Contrato de ciclo completo: se usa la dirección de recolección de la solicitud.'
                              : 'Contrato de disposición final.'
                          : wasteRequest.requiresTransport
                            ? `Contrato de transporte: se usa la dirección de ${terms.pickup} de la solicitud.`
                            : 'Contrato del servicio.'}{' '}
                    Los datos del representante legal quedan guardados en el cliente.
                </p>
            </div>
            {missing.length > 0 && (
                <Alert variant="destructive">
                    <AlertDescription>
                        Al cliente le falta: {missing.join(', ')}. Complétalo en el cliente antes de
                        cotizar, el contrato lo exige.
                    </AlertDescription>
                </Alert>
            )}
            <div className="grid gap-3 sm:grid-cols-3">
                <div className="grid gap-2">
                    <Label htmlFor="wr-contract-rep">Representante legal</Label>
                    <Input
                        id="wr-contract-rep"
                        value={values.legalRepresentative}
                        onChange={(e) => onChange({ legalRepresentative: e.target.value })}
                        maxLength={150}
                        required
                    />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="wr-contract-rep-doc">Cédula del representante</Label>
                    <Input
                        id="wr-contract-rep-doc"
                        value={values.legalRepresentativeDocument}
                        onChange={(e) => onChange({ legalRepresentativeDocument: sanitizeDigits(e.target.value, 10) })}
                        inputMode="numeric"
                        maxLength={10}
                        required
                    />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="wr-contract-rep-place">Lugar de expedición</Label>
                    <Input
                        id="wr-contract-rep-place"
                        value={values.legalRepresentativeDocumentPlace}
                        onChange={(e) =>
                            onChange({ legalRepresentativeDocumentPlace: e.target.value })
                        }
                        maxLength={80}
                        required
                    />
                </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
                <div className="grid gap-2">
                    <Label htmlFor="wr-contract-months">Duración (meses)</Label>
                    <Input
                        id="wr-contract-months"
                        type="number"
                        min={1}
                        max={MAX_CONTRACT_MONTHS}
                        step={1}
                        value={values.durationMonths ?? ''}
                        onChange={(e) => {
                            const next = e.target.value === '' ? null : Number(e.target.value);
                            onChange({
                                durationMonths: next !== null && Number.isNaN(next) ? null : next,
                                ...(next && next >= 1 && values.startDate
                                    ? { endDate: addMonthsToDateOnly(values.startDate, next) }
                                    : {}),
                            });
                        }}
                        aria-invalid={!!durationError}
                        required
                    />
                    {durationError && <p className="text-xs text-destructive">{durationError}</p>}
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="wr-contract-start">Fecha de inicio</Label>
                    <Input
                        id="wr-contract-start"
                        type="date"
                        value={values.startDate}
                        onChange={(e) =>
                            onChange({ startDate: e.target.value, durationMonths: undefined })
                        }
                        required
                    />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="wr-contract-end">Fecha de terminación</Label>
                    <Input
                        id="wr-contract-end"
                        type="date"
                        value={values.endDate}
                        min={values.startDate}
                        onChange={(e) =>
                            onChange({ endDate: e.target.value, durationMonths: undefined })
                        }
                        aria-invalid={!!dateError}
                        required
                    />
                    {dateError && <p className="text-xs text-destructive">{dateError}</p>}
                </div>
            </div>
            {showVehicles && (
                <div className="grid gap-2">
                    <div className="flex items-baseline justify-between gap-2">
                        <Label>
                            {fixedVehicles
                                ? 'Vehículos de entrega del cliente'
                                : 'Vehículos y conductores autorizados (opcional)'}
                        </Label>
                        {!fixedVehicles && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                    onChange({
                                        vehicles: [...values.vehicles, { ...emptyVehicleDraft }],
                                    })
                                }
                            >
                                <Plus />
                                Agregar
                            </Button>
                        )}
                    </div>
                    {values.vehicles.map((vehicle, index) => (
                        <div
                            key={index}
                            className={`grid gap-2 rounded-md border border-border p-2 sm:items-end ${
                                unifiedContract
                                    ? 'sm:grid-cols-[repeat(4,1fr)_auto]'
                                    : 'sm:grid-cols-[repeat(5,1fr)_auto]'
                            }`}
                        >
                            {vehicleFields.map((field) => (
                                <div key={field.key} className="grid gap-1">
                                    <Label
                                        htmlFor={`wr-contract-vehicle-${index}-${field.key}`}
                                        className="text-xs"
                                    >
                                        {field.label}
                                    </Label>
                                    <Input
                                        id={`wr-contract-vehicle-${index}-${field.key}`}
                                        value={vehicle[field.key]}
                                        readOnly={
                                            fixedVehicles &&
                                            (unifiedContract
                                                ? field.key === 'plate'
                                                : field.key === 'plate' ||
                                                  field.key === 'vehicleType')
                                        }
                                        onChange={(e) =>
                                            updateVehicle(index, { [field.key]: e.target.value })
                                        }
                                    />
                                </div>
                            ))}
                            {fixedVehicles ? (
                                <Select
                                    value=""
                                    onValueChange={(id) => {
                                        const driver = activeDrivers.find((d) => d.id === id);
                                        if (driver) {
                                            if (unifiedContract) {
                                                const { nombres, apellidos } = splitDriverName(
                                                    driver.name,
                                                );
                                                updateVehicle(index, {
                                                    nombres,
                                                    apellidos,
                                                    identificacion: driver.numberDocument,
                                                });
                                            } else {
                                                updateVehicle(index, {
                                                    driver: driver.name,
                                                    driverDocument: driver.numberDocument,
                                                });
                                            }
                                        }
                                    }}
                                >
                                    <SelectTrigger aria-label="Conductor de la flota del cliente">
                                        <SelectValue placeholder="Flota" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {activeDrivers.map((driver) => (
                                            <SelectItem key={driver.id} value={driver.id}>
                                                {driver.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            ) : (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label="Quitar vehículo"
                                    onClick={() =>
                                        onChange({
                                            vehicles: values.vehicles.filter((_, i) => i !== index),
                                        })
                                    }
                                >
                                    <Trash2 />
                                </Button>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
