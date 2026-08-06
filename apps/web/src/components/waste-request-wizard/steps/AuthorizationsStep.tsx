import { Label } from '../../ui/label';
import { Checkbox } from '../../ui/checkbox';
import type { StepProps } from '../types';

export function AuthorizationsStep({ form, setForm }: StepProps) {
    return (
        <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 rounded-lg border border-border p-3">
                <Checkbox
                    id="wrw-credit-study"
                    checked={form.creditStudyAuthorized}
                    onCheckedChange={(checked) => setForm({ ...form, creditStudyAuthorized: checked === true })}
                />
                <Label htmlFor="wrw-credit-study" className="font-normal">
                    Autorizo el estudio de crédito
                </Label>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-border p-3">
                <Checkbox
                    id="wrw-data-processing"
                    required
                    checked={form.dataProcessingAccepted}
                    onCheckedChange={(checked) => setForm({ ...form, dataProcessingAccepted: checked === true })}
                />
                <Label htmlFor="wrw-data-processing" className="font-normal">
                    Acepto la Política de Tratamiento de Datos Personales
                </Label>
            </div>
        </div>
    );
}
