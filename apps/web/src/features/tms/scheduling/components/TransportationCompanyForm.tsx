import { documentNumberInputMode, sanitizeDocumentNumber } from '@/lib/input-masks';
import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    createTransportationCompanySchema,
    transportationCompanyEmailSchema,
    transportationCompanyPhoneSchema,
    type CreateTransportationCompany,
    type TransportationCompany,
    type TransportationCompanyDocumentType,
    type TransportationCompanyEmailType,
    type TransportationCompanyPhoneType,
} from '@repo/shared';
import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { schedulingKeys } from '../api/query-keys';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

const documentTypeLabels: Record<TransportationCompanyDocumentType, string> = {
    NIT: 'NIT',
    CC: 'Cédula de ciudadanía',
    CE: 'Cédula de extranjería',
    PASAPORTE: 'Pasaporte',
};

// Matches the max length each pattern in documentNumberPatterns (transportation-company.ts)
// allows, so the field can't be typed past what the format actually accepts.
const documentNumberMaxLength: Record<TransportationCompanyDocumentType, number> = {
    NIT: 12,
    CC: 10,
    CE: 7,
    PASAPORTE: 9,
};

const phoneTypeLabels: Record<TransportationCompanyPhoneType, string> = {
    FIJO: 'Fijo',
    CELULAR: 'Celular',
};

const emailTypeLabels: Record<TransportationCompanyEmailType, string> = {
    PRINCIPAL: 'Principal',
    FACTURACION: 'Facturación',
    OTRO: 'Otro',
};

type PhoneDraft = { id: string; type: TransportationCompanyPhoneType; countryCode: string; phone: string };
type EmailDraft = { id: string; type: TransportationCompanyEmailType; email: string };

type CompanyFormState = {
    name: string;
    typeDocument: TransportationCompanyDocumentType | '';
    numberDocument: string;
    country: string;
    deparment: string;
    city: string;
    address: string;
    phones: PhoneDraft[];
    emails: EmailDraft[];
};

function emptyForm(): CompanyFormState {
    return {
        name: '',
        typeDocument: '',
        numberDocument: '',
        country: '',
        deparment: '',
        city: '',
        address: '',
        phones: [],
        emails: [],
    };
}

function newId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function TransportationCompanyForm({
    company,
    onDone,
}: {
    company?: TransportationCompany;
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<CompanyFormState>(
        company
            ? {
                  name: company.name,
                  typeDocument: company.typeDocument,
                  numberDocument: company.numberDocument,
                  country: company.country,
                  deparment: company.deparment,
                  city: company.city,
                  address: company.address,
                  phones: company.phones.map((p) => ({ id: p.id, type: p.type, countryCode: p.countryCode, phone: p.phone })),
                  emails: company.emails.map((e) => ({ id: e.id, type: e.type, email: e.email })),
              }
            : emptyForm(),
    );
    const [submitted, setSubmitted] = useState(false);

    const parseResult = useMemo(
        () =>
            createTransportationCompanySchema.safeParse({
                ...form,
                phones: form.phones.map(({ type, countryCode, phone }) => ({ type, countryCode, phone })),
                emails: form.emails.map(({ type, email }) => ({ type, email })),
            }),
        [form],
    );

    const fieldErrors = useMemo(() => {
        if (parseResult.success) return {};
        const errors: Record<string, string> = {};
        for (const issue of parseResult.error.issues) {
            const key = String(issue.path[0] ?? '');
            if (key && !errors[key]) errors[key] = issue.message;
        }
        return errors;
    }, [parseResult]);

    const [phoneDraft, setPhoneDraft] = useState<{ type: TransportationCompanyPhoneType; countryCode: string; phone: string }>({
        type: 'CELULAR',
        countryCode: '+57',
        phone: '',
    });
    const [phoneDraftError, setPhoneDraftError] = useState<string | null>(null);

    const [emailDraft, setEmailDraft] = useState<{ type: TransportationCompanyEmailType; email: string }>({
        type: 'PRINCIPAL',
        email: '',
    });
    const [emailDraftError, setEmailDraftError] = useState<string | null>(null);

    const save = useMutation({
        mutationFn: async (payload: CreateTransportationCompany) => {
            if (company) {
                return apiClient.patch<TransportationCompany>(
                    `/api/carriers/${company.id}`,
                    payload,
                );
            }
            return apiClient.post<TransportationCompany>('/api/carriers', payload);
        },
        onSuccess: async () => {
            toast.success(company ? 'Empresa de transporte actualizada.' : 'Empresa de transporte creada.');
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.transportationCompanies() });
            onDone();
        },
    });

    function addPhone() {
        const result = transportationCompanyPhoneSchema.safeParse(phoneDraft);
        if (!result.success) {
            setPhoneDraftError(result.error.issues[0]?.message ?? 'Teléfono inválido.');
            return;
        }
        setForm((prev) => ({ ...prev, phones: [...prev.phones, { id: newId(), ...result.data }] }));
        setPhoneDraft({ type: 'CELULAR', countryCode: phoneDraft.countryCode, phone: '' });
        setPhoneDraftError(null);
    }

    function removePhone(id: string) {
        setForm((prev) => ({ ...prev, phones: prev.phones.filter((p) => p.id !== id) }));
    }

    function addEmail() {
        const result = transportationCompanyEmailSchema.safeParse(emailDraft);
        if (!result.success) {
            setEmailDraftError(result.error.issues[0]?.message ?? 'Correo inválido.');
            return;
        }
        setForm((prev) => ({ ...prev, emails: [...prev.emails, { id: newId(), ...result.data }] }));
        setEmailDraft({ type: emailDraft.type, email: '' });
        setEmailDraftError(null);
    }

    function removeEmail(id: string) {
        setForm((prev) => ({ ...prev, emails: prev.emails.filter((e) => e.id !== id) }));
    }

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setSubmitted(true);

        if (!parseResult.success) {
            toast.error('Existen campos requeridos sin diligenciar o inválidos.');
            return;
        }

        save.mutate(parseResult.data);
    }

    const showError = (field: string) => submitted && fieldErrors[field];

    return (
        <>
            <DialogHeader>
                <DialogTitle>{company ? 'Editar empresa de transporte' : 'Crear empresa de transporte'}</DialogTitle>
                <DialogDescription>
                    {company
                        ? 'Modifica los datos de la empresa de transporte.'
                        : 'Completa los datos para registrar una empresa de transporte.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
                <div className="flex flex-col gap-4">
                    {save.error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(save.error as ApiError).message ?? 'No se pudo guardar la empresa de transporte.'}
                            </AlertDescription>
                        </Alert>
                    )}

                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="company-name">Nombre</Label>
                            <Input
                                id="company-name"
                                required
                                aria-invalid={!!showError('name')}
                                value={form.name}
                                onChange={(e) => setForm({ ...form, name: e.target.value })}
                            />
                            {showError('name') && <p className="text-xs text-destructive">{fieldErrors.name}</p>}
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="company-type-document">Tipo de documento</Label>
                            <Select
                                value={form.typeDocument}
                                onValueChange={(value) =>
                                    setForm({ ...form, typeDocument: value as TransportationCompanyDocumentType })
                                }
                            >
                                <SelectTrigger id="company-type-document" className="w-full" aria-invalid={!!showError('typeDocument')}>
                                    <SelectValue placeholder="Selecciona un tipo" />
                                </SelectTrigger>
                                <SelectContent>
                                    {(Object.keys(documentTypeLabels) as TransportationCompanyDocumentType[]).map((type) => (
                                        <SelectItem key={type} value={type}>
                                            {documentTypeLabels[type]}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {showError('typeDocument') && (
                                <p className="text-xs text-destructive">{fieldErrors.typeDocument}</p>
                            )}
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="company-number-document">Número de identificación</Label>
                            <Input
                                id="company-number-document"
                                required
                                aria-invalid={!!showError('numberDocument')}
                                maxLength={form.typeDocument ? documentNumberMaxLength[form.typeDocument] : undefined}
                                value={form.numberDocument}
                                inputMode={documentNumberInputMode(form.typeDocument)}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        numberDocument: sanitizeDocumentNumber(form.typeDocument, e.target.value).replace(/\./g, ''),
                                    })
                                }
                            />
                            {showError('numberDocument') && (
                                <p className="text-xs text-destructive">{fieldErrors.numberDocument}</p>
                            )}
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="company-country">País</Label>
                            <Input
                                id="company-country"
                                required
                                aria-invalid={!!showError('country')}
                                value={form.country}
                                onChange={(e) => setForm({ ...form, country: e.target.value })}
                            />
                            {showError('country') && <p className="text-xs text-destructive">{fieldErrors.country}</p>}
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="company-department">Departamento</Label>
                            <Input
                                id="company-department"
                                required
                                aria-invalid={!!showError('deparment')}
                                value={form.deparment}
                                onChange={(e) => setForm({ ...form, deparment: e.target.value })}
                            />
                            {showError('deparment') && <p className="text-xs text-destructive">{fieldErrors.deparment}</p>}
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="company-city">Ciudad</Label>
                            <Input
                                id="company-city"
                                required
                                aria-invalid={!!showError('city')}
                                value={form.city}
                                onChange={(e) => setForm({ ...form, city: e.target.value })}
                            />
                            {showError('city') && <p className="text-xs text-destructive">{fieldErrors.city}</p>}
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="company-address">Dirección</Label>
                            <Input
                                id="company-address"
                                required
                                aria-invalid={!!showError('address')}
                                value={form.address}
                                onChange={(e) => setForm({ ...form, address: e.target.value })}
                            />
                            {showError('address') && <p className="text-xs text-destructive">{fieldErrors.address}</p>}
                        </div>
                    </div>

                    <div className="grid gap-2 rounded-lg border border-border p-3">
                        <Label>Teléfonos</Label>
                        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_1.5fr_auto]">
                            <Select
                                value={phoneDraft.type}
                                onValueChange={(value) =>
                                    setPhoneDraft({ ...phoneDraft, type: value as TransportationCompanyPhoneType })
                                }
                            >
                                <SelectTrigger className="w-full" aria-label="Tipo de teléfono">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {(Object.keys(phoneTypeLabels) as TransportationCompanyPhoneType[]).map((type) => (
                                        <SelectItem key={type} value={type}>
                                            {phoneTypeLabels[type]}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Input
                                placeholder="Indicativo"
                                aria-label="Indicativo telefónico"
                                value={phoneDraft.countryCode}
                                onChange={(e) => setPhoneDraft({ ...phoneDraft, countryCode: e.target.value })}
                            />
                            <Input
                                placeholder="Teléfono"
                                aria-label="Número de teléfono"
                                value={phoneDraft.phone}
                                onChange={(e) => setPhoneDraft({ ...phoneDraft, phone: e.target.value })}
                            />
                            <Button type="button" variant="outline" onClick={addPhone}>
                                <Plus />
                                Agregar
                            </Button>
                        </div>
                        {phoneDraftError && <p className="text-xs text-destructive">{phoneDraftError}</p>}
                        {form.phones.length > 0 && (
                            <ul className="flex flex-col gap-1">
                                {form.phones.map((p) => (
                                    <li
                                        key={p.id}
                                        className="flex items-center justify-between rounded-md bg-muted px-2.5 py-1.5 text-sm"
                                    >
                                        <span>
                                            {phoneTypeLabels[p.type]} · {p.countryCode} {p.phone}
                                        </span>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon-sm"
                                            onClick={() => removePhone(p.id)}
                                        >
                                            <Trash2 />
                                            <span className="sr-only">Eliminar</span>
                                        </Button>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {showError('phones') && <p className="text-xs text-destructive">{fieldErrors.phones}</p>}
                    </div>

                    <div className="grid gap-2 rounded-lg border border-border p-3">
                        <Label>Correos electrónicos</Label>
                        <div className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
                            <Select
                                value={emailDraft.type}
                                onValueChange={(value) =>
                                    setEmailDraft({ ...emailDraft, type: value as TransportationCompanyEmailType })
                                }
                            >
                                <SelectTrigger className="w-full" aria-label="Tipo de correo">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {(Object.keys(emailTypeLabels) as TransportationCompanyEmailType[]).map((type) => (
                                        <SelectItem key={type} value={type}>
                                            {emailTypeLabels[type]}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Input
                                type="email"
                                placeholder="correo@empresa.com"
                                aria-label="Correo electrónico"
                                value={emailDraft.email}
                                onChange={(e) => setEmailDraft({ ...emailDraft, email: e.target.value })}
                            />
                            <Button type="button" variant="outline" onClick={addEmail}>
                                <Plus />
                                Agregar
                            </Button>
                        </div>
                        {emailDraftError && <p className="text-xs text-destructive">{emailDraftError}</p>}
                        {form.emails.length > 0 && (
                            <ul className="flex flex-col gap-1">
                                {form.emails.map((e) => (
                                    <li
                                        key={e.id}
                                        className="flex items-center justify-between rounded-md bg-muted px-2.5 py-1.5 text-sm"
                                    >
                                        <span>
                                            {emailTypeLabels[e.type]} · {e.email}
                                        </span>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon-sm"
                                            onClick={() => removeEmail(e.id)}
                                        >
                                            <Trash2 />
                                            <span className="sr-only">Eliminar</span>
                                        </Button>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {showError('emails') && <p className="text-xs text-destructive">{fieldErrors.emails}</p>}
                    </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending || !isOnline}>
                        {save.isPending ? 'Guardando…' : 'Guardar'}
                    </Button>
                </div>
            </form>
        </>
    );
}
