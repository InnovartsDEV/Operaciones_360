import { memo } from 'react';
import { isRutRequired } from '@repo/shared';
import type { WasteRequestPrecheckResult } from '@repo/shared';
import { AlertTriangle, Info, Loader2, ShieldCheck } from 'lucide-react';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { Checkbox } from '../../ui/checkbox';
import { Alert, AlertDescription } from '../../ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select';
import type { StepProps } from '../types';
import { WizardSection } from '../WizardSection';

function FieldHint({ children }: { children: React.ReactNode }) {
    return <p className="text-xs text-muted-foreground">{children}</p>;
}

export const RequesterStep = memo(function RequesterStep({
    form,
    setForm,
    catalogs,
    precheck,
    isChecking,
    precheckError,
    hideNotices = false,
}: StepProps & {
    precheck: WasteRequestPrecheckResult | null;
    isChecking: boolean;
    precheckError: string | null;
    hideNotices?: boolean;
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
                      text: 'El cliente aún no está verificado en SIESA. Deberás cargar los documentos de soporte en el siguiente paso.',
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
            <WizardSection title="Documentación">
                <div className="grid items-start gap-4 sm:grid-cols-2 2xl:grid-cols-3">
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
                                readOnly
                                disabled
                                value={form.requesterDocumentNumber}
                                className="pr-9"
                            />
                            {isChecking && (
                                <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
                            )}
                        </div>
                        <FieldHint>
                            Tomado del cliente. Si el cliente aún no está verificado en SIESA,
                            te pediremos soportes adicionales.
                        </FieldHint>
                    </div>
                    {showRut && (
                        <div className="grid gap-2 sm:col-span-2 2xl:col-span-1">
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
            </WizardSection>

            {precheckBanner && (!hideNotices || precheckBanner.kind === 'destructive') && (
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

            <WizardSection title="Datos del solicitante">
                <div className="grid items-start gap-4 sm:grid-cols-2 2xl:grid-cols-3">
                    <div className="grid gap-2 sm:col-span-2 2xl:col-span-1">
                        <Label htmlFor="wrw-name">Razón social / Nombre</Label>
                        <Input
                            id="wrw-name"
                            required
                            readOnly
                            disabled
                            value={form.requesterName}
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
            </WizardSection>

            <WizardSection
                title="Representante legal"
                hint="Datos de quien firma el contrato. Si ya los registraste antes, vienen diligenciados; revísalos."
            >
                <div className="grid items-start gap-4 sm:grid-cols-2 2xl:grid-cols-3">
                    <div className="grid gap-2 sm:col-span-2 2xl:col-span-1">
                        <Label htmlFor="wrw-legal-rep">Nombre del representante legal</Label>
                        <Input
                            id="wrw-legal-rep"
                            required
                            maxLength={150}
                            autoComplete="name"
                            value={form.legalRepresentative}
                            onChange={(e) => setForm({ ...form, legalRepresentative: e.target.value })}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="wrw-legal-rep-doc">Cédula del representante</Label>
                        <Input
                            id="wrw-legal-rep-doc"
                            required
                            maxLength={30}
                            inputMode="numeric"
                            value={form.legalRepresentativeDocument}
                            onChange={(e) => setForm({ ...form, legalRepresentativeDocument: e.target.value })}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="wrw-legal-rep-place">Lugar de expedición</Label>
                        <Input
                            id="wrw-legal-rep-place"
                            required
                            maxLength={80}
                            placeholder="Ej. Bogotá"
                            value={form.legalRepresentativeDocumentPlace}
                            onChange={(e) =>
                                setForm({ ...form, legalRepresentativeDocumentPlace: e.target.value })
                            }
                        />
                    </div>
                </div>
            </WizardSection>

            <WizardSection title="Otros" hint="Marca si eres entidad prestadora de servicios públicos.">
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
            </WizardSection>

            <WizardSection title="Tipo de recursos" hint="Seleccione el tipo de recursos que respaldan la contratación de la cual se derivan los residuos, según corresponda.">
                <div className="flex flex-col gap-2">
                    <label
                        htmlFor="wrw-contract-public"
                        className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-muted/40"
                    >
                        <Checkbox
                            id="wrw-contract-public"
                            checked={form.contractType === 'PUBLIC'}
                            onCheckedChange={(checked) =>
                                setForm({
                                    ...form,
                                    contractType: checked === true ? 'PUBLIC' : null,
                                })
                            }
                        />
                        <div className="flex flex-col gap-0.5">
                            <span className="text-sm font-medium text-foreground">
                                Recursos públicos
                            </span>
                            <span className="text-xs text-muted-foreground">
                                contratación financiada total o parcialmente con recursos públicos.
                            </span>
                        </div>
                    </label>
                    <label
                        htmlFor="wrw-contract-private"
                        className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-muted/40"
                    >
                        <Checkbox
                            id="wrw-contract-private"
                            checked={form.contractType === 'PRIVATE'}
                            onCheckedChange={(checked) =>
                                setForm({
                                    ...form,
                                    contractType: checked === true ? 'PRIVATE' : null,
                                })
                            }
                        />
                        <div className="flex flex-col gap-0.5">
                            <span className="text-sm font-medium text-foreground">
                                Recursos privados
                            </span>
                            <span className="text-xs text-muted-foreground">
                                contratación financiada con recursos privados.
                            </span>
                        </div>
                    </label>
                    <label
                        htmlFor="wrw-contract-mixed"
                        className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-muted/40"
                    >
                        <Checkbox
                            id="wrw-contract-mixed"
                            checked={form.contractType === 'MIXTO'}
                            onCheckedChange={(checked) =>
                                setForm({
                                    ...form,
                                    contractType: checked === true ? 'MIXTO' : null,
                                })
                            }
                        />
                        <div className="flex flex-col gap-0.5">
                            <span className="text-sm font-medium text-foreground">
                                Recursos mixtos
                            </span>
                            <span className="text-xs text-muted-foreground">
                                Si la contratación cuenta con financiación mixta, por favor seleccione esta opción.
                            </span>
                        </div>
                    </label>
                </div>
            </WizardSection>

            <WizardSection title="Generador de residuos">
                <div className="flex flex-col overflow-hidden rounded-lg border border-border">
                    <label
                        htmlFor="wrw-waste-generator"
                        className="flex flex-1 cursor-pointer items-center gap-3 p-3 transition-colors hover:bg-muted/40"
                    >
                        <Checkbox
                            id="wrw-waste-generator"
                            checked={form.isWasteGenerator}
                            onCheckedChange={(checked) =>
                                setForm({
                                    ...form,
                                    isWasteGenerator: checked === true,
                                    wasteGeneratorName:
                                        checked === true ? form.wasteGeneratorName : null,
                                })
                            }
                        />
                        <div className="flex flex-col gap-0.5">
                            <span className="text-sm font-medium text-foreground">
                                Generador de residuos
                            </span>
                            <span className="text-xs text-muted-foreground">
                                Marca si el solicitante es generador directo de residuos.
                            </span>
                        </div>
                    </label>
                    {form.isWasteGenerator && (
                        <div className="grid flex-1 content-start gap-2 p-3">
                            <Label htmlFor="wrw-waste-generator-name">
                                Nombre del generador de residuos
                            </Label>
                            <Input
                                id="wrw-waste-generator-name"
                                required
                                placeholder="Nombre o razón social del generador"
                                value={form.wasteGeneratorName ?? ''}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        wasteGeneratorName: e.target.value || null,
                                    })
                                }
                                className='lg:max-w-sm'
                            />
                            <FieldHint>
                                Si el generador de residuos es el mismo solicitante, ingrese nuevamente el
                                nombre de su empresa.
                            </FieldHint>
                        </div>
                    )}
                </div>
            </WizardSection>

            {!hideNotices && precheck && !precheck.isNewClient && !precheck.hasOverdue && !precheck.carteraCheckFailed && (
                <div className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-foreground">
                    <ShieldCheck className="size-4 text-primary" />
                    <span>Documento verificado como cliente.</span>
                </div>
            )}
        </div>
    );
});