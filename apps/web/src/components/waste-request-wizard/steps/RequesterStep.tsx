import { isRutRequired } from '@repo/shared';
import type { WasteRequestPrecheckResult } from '@repo/shared';
import { AlertTriangle, Info, Loader2 } from 'lucide-react';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { Checkbox } from '../../ui/checkbox';
import { Alert, AlertDescription } from '../../ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select';
import type { StepProps } from '../types';

export function RequesterStep({
    form,
    setForm,
    catalogs,
    precheck,
    isChecking,
    precheckError,
}: StepProps & {
    precheck: WasteRequestPrecheckResult | null;
    isChecking: boolean;
    precheckError: string | null;
}) {
    const docType = catalogs.documentType.find((p) => p.id === form.requesterDocumentTypeId);
    const showRut = isRutRequired(docType?.code);

    return (
        <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-2">
                    <Label htmlFor="wrw-document-type">Tipo de documento</Label>
                    <Select
                        value={form.requesterDocumentTypeId || undefined}
                        onValueChange={(value) => {
                            const next = catalogs.documentType.find((p) => p.id === value);
                            setForm({
                                ...form,
                                requesterDocumentTypeId: value,
                                requesterRut: isRutRequired(next?.code) ? form.requesterRut : null,
                            });
                        }}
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
                    <div className="relative">
                        <Input
                            id="wrw-document-number"
                            required
                            value={form.requesterDocumentNumber}
                            onChange={(e) =>
                                setForm({ ...form, requesterDocumentNumber: e.target.value })
                            }
                        />
                        {isChecking && (
                            <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
                        )}
                    </div>
                </div>
                {showRut && (
                    <div className="grid gap-2 sm:col-span-2">
                        <Label htmlFor="wrw-rut">RUT (número)</Label>
                        <Input
                            id="wrw-rut"
                            required
                            maxLength={20}
                            value={form.requesterRut ?? ''}
                            onChange={(e) =>
                                setForm({ ...form, requesterRut: e.target.value || null })
                            }
                        />
                    </div>
                )}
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

            {precheckError && (
                <Alert variant="destructive">
                    <AlertTriangle />
                    <AlertDescription>{precheckError}</AlertDescription>
                </Alert>
            )}

            {precheck?.isNewClient && (
                <Alert>
                    <Info />
                    <AlertDescription>
                        No encontramos este documento como cliente. Deberás cargar los documentos
                        de soporte en el siguiente paso.
                    </AlertDescription>
                </Alert>
            )}

            {precheck && !precheck.isNewClient && precheck.hasOverdue && (
                <Alert variant="warning">
                    <AlertTriangle />
                    <AlertDescription>
                        Tu cuenta presenta cartera pendiente. El área comercial revisará la
                        solicitud antes de continuar.
                    </AlertDescription>
                </Alert>
            )}

            {precheck?.carteraCheckFailed && (
                <Alert variant="warning">
                    <AlertTriangle />
                    <AlertDescription>
                        No fue posible validar la cartera en este momento. La solicitud quedará
                        pendiente de validación.
                    </AlertDescription>
                </Alert>
            )}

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
