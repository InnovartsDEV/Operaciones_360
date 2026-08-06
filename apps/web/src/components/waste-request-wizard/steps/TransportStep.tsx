import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { Textarea } from '../../ui/textarea';
import { Checkbox } from '../../ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select';
import type { StepProps } from '../types';

export function TransportStep({ form, setForm, catalogs }: StepProps) {
    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                    <Checkbox
                        id="wrw-requires-transport"
                        checked={form.requiresTransport}
                        onCheckedChange={(checked) =>
                            setForm({
                                ...form,
                                requiresTransport: checked === true,
                                pickupAddress: checked === true ? form.pickupAddress : null,
                                pickupFrequencyId: checked === true ? form.pickupFrequencyId : null,
                            })
                        }
                    />
                    <Label htmlFor="wrw-requires-transport" className="font-normal">
                        Requiere que RCH transporte el residuo
                    </Label>
                </div>
                {form.requiresTransport && (
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="wrw-pickup-address">Dirección de recolección</Label>
                            <Input
                                id="wrw-pickup-address"
                                required
                                value={form.pickupAddress ?? ''}
                                onChange={(e) => setForm({ ...form, pickupAddress: e.target.value || null })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="wrw-pickup-frequency">Frecuencia de recolección</Label>
                            <Select
                                value={form.pickupFrequencyId ?? undefined}
                                onValueChange={(value) => setForm({ ...form, pickupFrequencyId: value })}
                            >
                                <SelectTrigger id="wrw-pickup-frequency" className="w-full">
                                    <SelectValue placeholder="Selecciona" />
                                </SelectTrigger>
                                <SelectContent>
                                    {catalogs.pickupFrequency.map((p) => (
                                        <SelectItem key={p.id} value={p.id}>
                                            {p.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                )}
            </div>

            <div className="grid gap-2">
                <Label htmlFor="wrw-observations">Observaciones</Label>
                <Textarea
                    id="wrw-observations"
                    maxLength={1000}
                    value={form.observations ?? ''}
                    onChange={(e) => setForm({ ...form, observations: e.target.value || null })}
                    placeholder="Información adicional para la cotización (opcional)"
                />
            </div>
        </div>
    );
}
