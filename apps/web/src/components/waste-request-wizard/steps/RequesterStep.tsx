import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { Checkbox } from '../../ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select';
import type { StepProps } from '../types';

export function RequesterStep({ form, setForm, catalogs }: StepProps) {
    return (
        <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-2">
                    <Label htmlFor="wrw-document-type">Tipo de documento</Label>
                    <Select
                        value={form.requesterDocumentTypeId || undefined}
                        onValueChange={(value) => setForm({ ...form, requesterDocumentTypeId: value })}
                    >
                        <SelectTrigger id="wrw-document-type" className="w-full">
                            <SelectValue placeholder="Selecciona" />
                        </SelectTrigger>
                        <SelectContent>
                            {catalogs.documentType.map((p) => (
                                <SelectItem key={p.id} value={p.id}>
                                    {p.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="wrw-document-number">Número de documento</Label>
                    <Input
                        id="wrw-document-number"
                        required
                        value={form.requesterDocumentNumber}
                        onChange={(e) => setForm({ ...form, requesterDocumentNumber: e.target.value })}
                    />
                </div>
                <div className="grid gap-2 sm:col-span-2">
                    <Label htmlFor="wrw-name">Razón social / Nombre</Label>
                    <Input
                        id="wrw-name"
                        required
                        value={form.requesterName}
                        onChange={(e) => setForm({ ...form, requesterName: e.target.value })}
                    />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="wrw-email">Correo electrónico</Label>
                    <Input
                        id="wrw-email"
                        type="email"
                        required
                        value={form.requesterEmail}
                        onChange={(e) => setForm({ ...form, requesterEmail: e.target.value })}
                    />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="wrw-phone">Teléfono de contacto</Label>
                    <Input
                        id="wrw-phone"
                        required
                        value={form.requesterPhone}
                        onChange={(e) => setForm({ ...form, requesterPhone: e.target.value })}
                    />
                </div>
            </div>

            <div className="flex items-center gap-2">
                <Checkbox
                    id="wrw-public-utility"
                    checked={form.isPublicUtility}
                    onCheckedChange={(checked) =>
                        setForm({
                            ...form,
                            isPublicUtility: checked === true,
                            nuapCode: checked === true ? form.nuapCode : null,
                        })
                    }
                />
                <Label htmlFor="wrw-public-utility" className="font-normal">
                    Es empresa prestadora de servicios públicos
                </Label>
            </div>
            {form.isPublicUtility && (
                <div className="grid gap-2">
                    <Label htmlFor="wrw-nuap">Código NUAP</Label>
                    <Input
                        id="wrw-nuap"
                        required
                        value={form.nuapCode ?? ''}
                        onChange={(e) => setForm({ ...form, nuapCode: e.target.value || null })}
                    />
                </div>
            )}
        </div>
    );
}
