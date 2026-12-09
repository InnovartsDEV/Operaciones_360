import type { ClientDeliveryReference, Parameter } from '@repo/shared';
import type { DeliveryWasteLine } from './delivery-helpers';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export function DeliveryWastesField({
    reference,
    lines,
    units,
    onChange,
    idPrefix,
}: {
    reference: ClientDeliveryReference;
    lines: DeliveryWasteLine[];
    units: Parameter[];
    onChange: (lines: DeliveryWasteLine[]) => void;
    idPrefix: string;
}) {
    function update(wasteTypeId: string, patch: Partial<DeliveryWasteLine>) {
        onChange(lines.map((line) => (line.wasteTypeId === wasteTypeId ? { ...line, ...patch } : line)));
    }

    return (
        <div className="flex flex-col gap-2">
            {lines.map((line) => {
                const waste = reference.wastes.find((item) => item.wasteTypeId === line.wasteTypeId);
                if (!waste) return null;
                const inputId = `${idPrefix}-${line.wasteTypeId}`;
                return (
                    <div
                        key={line.wasteTypeId}
                        className="grid items-center gap-2 rounded-md border p-3 sm:grid-cols-[1fr_8rem_10rem]"
                    >
                        <label htmlFor={`${inputId}-check`} className="flex items-center gap-2 text-sm">
                            <Checkbox
                                id={`${inputId}-check`}
                                checked={line.selected}
                                onCheckedChange={(checked) => update(line.wasteTypeId, { selected: checked === true })}
                            />
                            {waste.wasteTypeName}
                        </label>
                        <Input
                            id={`${inputId}-qty`}
                            inputMode="decimal"
                            placeholder="Cantidad"
                            aria-label={`Cantidad de ${waste.wasteTypeName}`}
                            disabled={!line.selected}
                            value={line.quantity}
                            onChange={(event) => update(line.wasteTypeId, { quantity: event.target.value })}
                        />
                        <Select
                            value={line.measurementUnitId}
                            disabled={!line.selected}
                            onValueChange={(value) => update(line.wasteTypeId, { measurementUnitId: value })}
                        >
                            <SelectTrigger className="w-full" aria-label={`Unidad de ${waste.wasteTypeName}`}>
                                <SelectValue placeholder="Unidad" />
                            </SelectTrigger>
                            <SelectContent>
                                {units.map((unit) => (
                                    <SelectItem key={unit.id} value={unit.id}>
                                        {unit.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                );
            })}
        </div>
    );
}
