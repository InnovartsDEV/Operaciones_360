import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select';
import type { StepProps } from '../types';

export function WasteDetailStep({ form, setForm, catalogs }: StepProps) {
    return (
        <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
                <Label htmlFor="wrw-waste-type">Tipo de residuo</Label>
                <Select
                    value={form.wasteTypeId || undefined}
                    onValueChange={(value) => setForm({ ...form, wasteTypeId: value })}
                >
                    <SelectTrigger id="wrw-waste-type" className="w-full">
                        <SelectValue placeholder="Selecciona" />
                    </SelectTrigger>
                    <SelectContent>
                        {catalogs.wasteType.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                                {p.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            <div className="grid gap-2">
                <Label htmlFor="wrw-vehicle-type">Tipo de vehículo requerido</Label>
                <Select
                    value={form.vehicleTypeId ?? '__none__'}
                    onValueChange={(value) =>
                        setForm({ ...form, vehicleTypeId: value === '__none__' ? null : value })
                    }
                >
                    <SelectTrigger id="wrw-vehicle-type" className="w-full">
                        <SelectValue placeholder="Selecciona" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="__none__">Sin especificar</SelectItem>
                        {catalogs.vehicleType.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                                {p.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            <div className="grid gap-2">
                <Label htmlFor="wrw-quantity">Cantidad aproximada</Label>
                <Input
                    id="wrw-quantity"
                    type="number"
                    step="0.01"
                    min={0}
                    required
                    value={form.approximateQuantity}
                    onChange={(e) => setForm({ ...form, approximateQuantity: Number(e.target.value) })}
                />
            </div>
            <div className="grid gap-2">
                <Label htmlFor="wrw-measurement-unit">Unidad de medida</Label>
                <Select
                    value={form.measurementUnitId || undefined}
                    onValueChange={(value) => setForm({ ...form, measurementUnitId: value })}
                >
                    <SelectTrigger id="wrw-measurement-unit" className="w-full">
                        <SelectValue placeholder="Selecciona" />
                    </SelectTrigger>
                    <SelectContent>
                        {catalogs.measurementUnit.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                                {p.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
        </div>
    );
}
