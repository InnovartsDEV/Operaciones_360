import { sanitizeNit } from '@/lib/input-masks';
import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    CLIENT_DOCUMENT_INVALID_MESSAGE,
    isValidClientDocument,
    type Client,
    type CreateClient,
    type Member,
} from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { useHasModule } from '../../../../lib/permissions';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { OnlineButton } from '@/components/OnlineButton';

export const clientsQueryKey = ['clients'] as const;

const DOCUMENT_VALIDATION_EXEMPT_CODES = new Set(['1']);

const emptyForm: CreateClient = {
    code: '',
    name: '',
    document: '',
    isActive: true,
    isBusinessAgent: false,
    legalRepresentative: null,
    legalRepresentativeDocument: null,
    legalRepresentativeDocumentPlace: null,
    daysDelinquent: 0,
    environmentalAuthorityNum: null,
    address: null,
    phone: null,
    contact: '',
    email: null,
    billingEmail: null,
    economicActivity: '',
    admissionDate: '',
    city: '',
    deparment: '',
    country: '',
    domiciliary: false,
    idAssignedMember: null,
    isShip: false,
    isRouteSheet: false,
    isCheckEnabled: true,
    tolerance: 0,
    validationType: 1,
    isHospital: false,
    requiresExitWeighing: true,
    creditStatus: 'AL_DIA',
};

function toForm(client: Client): CreateClient {
    return {
        code: client.code,
        name: client.name,
        document: client.document,
        isActive: client.isActive,
        isBusinessAgent: client.isBusinessAgent,
        legalRepresentative: client.legalRepresentative,
        legalRepresentativeDocument: client.legalRepresentativeDocument,
        legalRepresentativeDocumentPlace: client.legalRepresentativeDocumentPlace,
        daysDelinquent: client.daysDelinquent,
        environmentalAuthorityNum: client.environmentalAuthorityNum,
        address: client.address,
        phone: client.phone,
        contact: client.contact,
        email: client.email,
        billingEmail: client.billingEmail,
        economicActivity: client.economicActivity,
        admissionDate: client.admissionDate,
        city: client.city,
        deparment: client.deparment,
        country: client.country,
        domiciliary: client.domiciliary,
        idAssignedMember: client.idAssignedMember,
        isShip: client.isShip,
        isRouteSheet: client.isRouteSheet,
        isCheckEnabled: client.isCheckEnabled,
        tolerance: client.tolerance,
        validationType: client.validationType,
        isHospital: client.isHospital,
        requiresExitWeighing: client.requiresExitWeighing,
        creditStatus: client.creditStatus,
    };
}

export function ClientForm({
    client,
    members,
    onDone,
}: {
    client?: Client;
    members?: Member[];
    onDone: () => void;
}) {
    const weighingEnabled = useHasModule('WEIGHING');
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<CreateClient>(client ? toForm(client) : emptyForm);
    const [submitted, setSubmitted] = useState(false);

    const save = useMutation({
        mutationFn: async () => {
            if (client) {
                return apiClient.patch<Client>(`/api/clients/${client.id}`, form);
            }
            return apiClient.post<Client>('/api/clients', form);
        },
        onSuccess: async () => {
            toast.success(client ? 'Cliente actualizado.' : 'Cliente creado.');
            await queryClient.invalidateQueries({ queryKey: clientsQueryKey });
            onDone();
        },
    });

    const skipDocumentValidation = DOCUMENT_VALIDATION_EXEMPT_CODES.has(form.code.trim());
    const documentValid = skipDocumentValidation || isValidClientDocument(form.document);
    const documentInvalid = submitted && !documentValid;

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setSubmitted(true);
        if (!documentValid) {
            toast.error(CLIENT_DOCUMENT_INVALID_MESSAGE);
            return;
        }
        save.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>{client ? 'Editar cliente' : 'Crear cliente'}</DialogTitle>
                <DialogDescription>
                    {client ? 'Modifica los datos del cliente.' : 'Completa los datos para crear un cliente.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-6">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo guardar el cliente.'}
                        </AlertDescription>
                    </Alert>
                )}

                <section className="flex flex-col gap-3">
                    <h3 className="text-sm font-medium text-muted-foreground">Identificación</h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="client-code">Código</Label>
                            <Input
                                id="client-code"
                                required
                                value={form.code}
                                onChange={(e) => setForm({ ...form, code: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-document">Documento (NIT/CC)</Label>
                            <Input
                                id="client-document"
                                required
                                aria-invalid={documentInvalid}
                                placeholder="900.123.456-8 o 1001015098"
                                maxLength={13}
                                value={form.document}
                                inputMode="numeric"
                                onChange={(e) => setForm({ ...form, document: sanitizeNit(e.target.value, 13) })}
                            />
                            {documentInvalid && (
                                <p className="text-xs text-destructive">
                                    {CLIENT_DOCUMENT_INVALID_MESSAGE}
                                </p>
                            )}
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="client-name">Nombre</Label>
                            <Input
                                id="client-name"
                                required
                                maxLength={150}
                                value={form.name}
                                onChange={(e) => setForm({ ...form, name: e.target.value })}
                            />
                        </div>
                    </div>
                </section>

                <section className="flex flex-col gap-3">
                    <h3 className="text-sm font-medium text-muted-foreground">Contacto</h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="client-phone">Teléfono</Label>
                            <Input
                                id="client-phone"
                                value={form.phone ?? ''}
                                onChange={(e) => setForm({ ...form, phone: e.target.value || null })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-contact">Contacto</Label>
                            <Input
                                id="client-contact"
                                value={form.contact}
                                onChange={(e) => setForm({ ...form, contact: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-email">Correo de inicio de sesión</Label>
                            <Input
                                id="client-email"
                                type="email"
                                aria-describedby="client-email-hint"
                                value={form.email ?? ''}
                                onChange={(e) => setForm({ ...form, email: e.target.value || null })}
                            />
                            <p id="client-email-hint" className="text-xs text-muted-foreground">
                                Con este correo se invita al cliente y entra al portal.
                            </p>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-billing-email">Correo de facturación</Label>
                            <Input
                                id="client-billing-email"
                                type="email"
                                aria-describedby="client-billing-email-hint"
                                value={form.billingEmail ?? ''}
                                onChange={(e) => setForm({ ...form, billingEmail: e.target.value || null })}
                            />
                            <p id="client-billing-email-hint" className="text-xs text-muted-foreground">
                                Viene de Siesa. No sirve para iniciar sesión.
                            </p>
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="client-address">Dirección</Label>
                            <Input
                                id="client-address"
                                value={form.address ?? ''}
                                onChange={(e) => setForm({ ...form, address: e.target.value || null })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-city">Ciudad</Label>
                            <Input
                                id="client-city"
                                value={form.city}
                                onChange={(e) => setForm({ ...form, city: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-deparment">Departamento</Label>
                            <Input
                                id="client-deparment"
                                value={form.deparment}
                                onChange={(e) => setForm({ ...form, deparment: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="client-country">País</Label>
                            <Input
                                id="client-country"
                                value={form.country}
                                onChange={(e) => setForm({ ...form, country: e.target.value })}
                            />
                        </div>
                    </div>
                </section>

                <section className="flex flex-col gap-3">
                    <h3 className="text-sm font-medium text-muted-foreground">Comercial</h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="client-credit-status">Estado de cartera</Label>
                            <Input
                                id="client-credit-status"
                                required
                                value={form.creditStatus}
                                onChange={(e) => setForm({ ...form, creditStatus: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-economic-activity">Actividad económica</Label>
                            <Input
                                id="client-economic-activity"
                                value={form.economicActivity}
                                onChange={(e) => setForm({ ...form, economicActivity: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-admission-date">Fecha de admisión (aaaa-mm-dd)</Label>
                            <Input
                                id="client-admission-date"
                                value={form.admissionDate}
                                onChange={(e) => setForm({ ...form, admissionDate: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-days-delinquent">Días en mora</Label>
                            <Input
                                id="client-days-delinquent"
                                type="number"
                                min={0}
                                value={form.daysDelinquent}
                                onChange={(e) => setForm({ ...form, daysDelinquent: Number(e.target.value) })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-tolerance">Tolerancia</Label>
                            <Input
                                id="client-tolerance"
                                type="number"
                                step="0.01"
                                value={form.tolerance ?? ''}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        tolerance: e.target.value === '' ? null : Number(e.target.value),
                                    })
                                }
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-validation-type">Tipo de validación</Label>
                            <Input
                                id="client-validation-type"
                                type="number"
                                value={form.validationType}
                                onChange={(e) => setForm({ ...form, validationType: Number(e.target.value) })}
                            />
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="client-assigned-member">Miembro asignado</Label>
                            <Select
                                value={form.idAssignedMember ?? '__none__'}
                                onValueChange={(value) =>
                                    setForm({ ...form, idAssignedMember: value === '__none__' ? null : value })
                                }
                            >
                                <SelectTrigger id="client-assigned-member" className="w-full">
                                    <SelectValue placeholder="Selecciona un miembro" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="__none__">Sin asignar</SelectItem>
                                    {members?.map((member) => (
                                        <SelectItem key={member.id} value={member.id}>
                                            {member.user.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </section>

                <section className="flex flex-col gap-3">
                    <h3 className="text-sm font-medium text-muted-foreground">Legal / ambiental</h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="client-legal-representative">Representante legal</Label>
                            <Input
                                id="client-legal-representative"
                                value={form.legalRepresentative ?? ''}
                                onChange={(e) =>
                                    setForm({ ...form, legalRepresentative: e.target.value || null })
                                }
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-legal-representative-document">
                                Cédula del representante legal
                            </Label>
                            <Input
                                id="client-legal-representative-document"
                                value={form.legalRepresentativeDocument ?? ''}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        legalRepresentativeDocument: e.target.value || null,
                                    })
                                }
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-legal-representative-document-place">
                                Lugar de expedición de la cédula
                            </Label>
                            <Input
                                id="client-legal-representative-document-place"
                                value={form.legalRepresentativeDocumentPlace ?? ''}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        legalRepresentativeDocumentPlace: e.target.value || null,
                                    })
                                }
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-environmental-authority-num">
                                Núm. autoridad ambiental
                            </Label>
                            <Input
                                id="client-environmental-authority-num"
                                value={form.environmentalAuthorityNum ?? ''}
                                onChange={(e) =>
                                    setForm({ ...form, environmentalAuthorityNum: e.target.value || null })
                                }
                            />
                        </div>
                    </div>
                </section>

                <section className="flex flex-col gap-3">
                    <h3 className="text-sm font-medium text-muted-foreground">Banderas</h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                        {(
                            [
                                // ['client-business-agent', 'Agente de comercio exterior', 'isBusinessAgent'],
                                ['client-domiciliary', 'Domiciliario', 'domiciliary'],
                                // ['client-is-ship', 'Barco', 'isShip'],
                                // ['client-route-sheet', 'Hoja de ruta', 'isRouteSheet'],
                                // ['client-check-enabled', 'Chequeo habilitado', 'isCheckEnabled'],
                                // ['client-is-hospital', 'Hospital', 'isHospital'],
                                ['client-exit-weighing', 'Pesar sus vehículos también al salir (si no, se usa la tara)', 'requiresExitWeighing'],
                                ['client-is-active', 'Activo', 'isActive'],
                            ] as const
                        ).filter(([, , key]) => weighingEnabled || key !== 'requiresExitWeighing').map(([id, label, key]) => (
                            <div key={id} className="flex items-center gap-2">
                                <Checkbox
                                    id={id}
                                    checked={form[key] ?? false}
                                    onCheckedChange={(checked) =>
                                        setForm({ ...form, [key]: checked === true })
                                    }
                                />
                                <Label htmlFor={id} className="font-normal">
                                    {label}
                                </Label>
                            </div>
                        ))}
                    </div>
                </section>

                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <OnlineButton type="submit" disabled={save.isPending || !isOnline}>
                        {save.isPending ? 'Guardando…' : 'Guardar'}
                    </OnlineButton>
                </div>
            </form>
        </>
    );
}
