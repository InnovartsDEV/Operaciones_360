import { isRutRequired } from '@repo/shared';
import type { WasteRequestPrecheckResult } from '@repo/shared';
import { AlertTriangle, Info, Loader2, ShieldCheck } from 'lucide-react';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { Checkbox } from '../../ui/checkbox';
import { Alert, AlertDescription } from '../../ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select';
import type { StepProps } from '../types';

function FieldHint({ children }: { children: React.ReactNode }) {
    return <p className="text-xs text-muted-foreground">{children}</p>;
}

function SubHeader({ title, hint }: { title: string; hint?: string }) {
    return (
        <div className="flex flex-col gap-0.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {title}
            </h3>
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
    );
}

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

    const precheckBanner: { kind: 'info' | 'warning' | 'destructive'; text: string } | null =
        precheckError
            ? { kind: 'destructive', text: precheckError }
            : precheck?.carteraCheckFailed
              ? {
                    kind: 'warning',
                    text: 'No fue posible validar tu información contra Siesa en este momento. Tu solicitud quedará pendiente de validación de cartera; no necesitas cargar documentos de cliente nuevo.',
                }
              : precheck?.isNewClient
                ? {
                      kind: 'info',
                      text: 'No encontramos este documento como cliente. Deberás cargar los documentos de soporte en el siguiente paso.',
                  }
                : precheck && !precheck.isNewClient && precheck.hasOverdue
                  ? {
                        kind: 'warning',
                        text: 'Tu cuenta presenta cartera pendiente. El área comercial revisará la solicitud antes de continuar.',
                    }
                  : precheck && !precheck.isNewClient
                    ? {
                          kind: 'info',
                          text: 'Cliente identificado. Continúa con los datos de contacto.',
                      }
                    : null;

    return (
        <div className="flex flex-col gap-6">
            <section className="flex flex-col gap-4">
                <SubHeader title="Documentación" />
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
                                autoComplete="off"
                                placeholder="Ej. 900123456"
                                value={form.requesterDocumentNumber}
                                onChange={(e) =>
                                    setForm({ ...form, requesterDocumentNumber: e.target.value })
                                }
                                className="pr-9"
                            />
                            {isChecking && (
                                <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
                            )}
                        </div>
                        <FieldHint>
                            Lo validamos contra SIESA en cuanto lo ingreses. Si eres cliente nuevo,
                            te pediremos soportes adicionales.
                        </FieldHint>
                    </div>
                    {showRut && (
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="wrw-rut">RUT (número)</Label>
                            <Input
                                id="wrw-rut"
                                required
                                maxLength={20}
                                placeholder="Ej. 123456789"
                                value={form.requesterRut ?? ''}
                                onChange={(e) =>
                                    setForm({ ...form, requesterRut: e.target.value || null })
                                }
                            />
                        </div>
                    )}
                </div>
            </section>

            {precheckBanner && (
                <Alert
                    variant={
                        precheckBanner.kind === 'destructive'
                            ? 'destructive'
                            : precheckBanner.kind === 'warning'
                              ? 'warning'
                              : 'default'
                    }
                >
                    {precheckBanner.kind === 'info' ? <Info /> : <AlertTriangle />}
                    <AlertDescription>{precheckBanner.text}</AlertDescription>
                </Alert>
            )}

            <section className="flex flex-col gap-4">
                <SubHeader title="Datos del solicitante" />
                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-2 sm:col-span-2">
                        <Label htmlFor="wrw-name">Razón social / Nombre</Label>
                        <Input
                            id="wrw-name"
                            required
                            autoComplete="organization"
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
                            autoComplete="email"
                            inputMode="email"
                            value={form.requesterEmail}
                            onChange={(e) => setForm({ ...form, requesterEmail: e.target.value })}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="wrw-phone">Teléfono de contacto</Label>
                        <Input
                            id="wrw-phone"
                            required
                            autoComplete="tel"
                            inputMode="tel"
                            placeholder="Ej. +57 300 123 4567"
                            value={form.requesterPhone}
                            onChange={(e) => setForm({ ...form, requesterPhone: e.target.value })}
                        />
                    </div>
                </div>
            </section>

            <section className="flex flex-col gap-3">
                <SubHeader title="Otros" hint="Marca si eres entidad prestadora de servicios públicos." />
                <label
                    htmlFor="wrw-public-utility"
                    className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-muted/40"
                >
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
                    <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-medium text-foreground">
                            Empresa prestadora de servicios públicos
                        </span>
                        <span className="text-xs text-muted-foreground">
                            Aplica si cuentas con código NUAP asignado por la autoridad ambiental.
                        </span>
                    </div>
                </label>
                {form.isPublicUtility && (
                    <div className="grid gap-2 pl-8">
                        <Label htmlFor="wrw-nuap">Código NUAP</Label>
                        <Input
                            id="wrw-nuap"
                            required
                            value={form.nuapCode ?? ''}
                            onChange={(e) => setForm({ ...form, nuapCode: e.target.value || null })}
                        />
                    </div>
                )}
            </section>

            {precheck && !precheck.isNewClient && !precheck.hasOverdue && !precheck.carteraCheckFailed && (
                <div className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-foreground">
                    <ShieldCheck className="size-4 text-primary" />
                    <span>Documento verificado como cliente.</span>
                </div>
            )}
        </div>
    );
}