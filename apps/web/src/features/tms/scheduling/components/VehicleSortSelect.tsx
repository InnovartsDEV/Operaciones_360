import { VEHICLE_SORT_OPTIONS, type VehicleSortKey } from '../../../../lib/vehicle-cards';
import { Label } from '../../../../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';

type VehicleSortSelectProps = {
    value: VehicleSortKey;
    onChange: (value: VehicleSortKey) => void;
};

export function VehicleSortSelect({ value, onChange }: VehicleSortSelectProps) {
    return (
        <div className="flex flex-col gap-1.5 sm:w-48">
            <Label htmlFor="vehicle-sort">Ordenar por</Label>
            <Select value={value} onValueChange={(next) => onChange(next as VehicleSortKey)}>
                <SelectTrigger id="vehicle-sort" className="w-full">
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    {VEHICLE_SORT_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                            {option.label}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    );
}
