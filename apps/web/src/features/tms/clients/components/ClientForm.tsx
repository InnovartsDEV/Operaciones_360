import { sanitizeNit } from '@/lib/input-masks';
import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    CLIENT_DOCUMENT_INVALID_MESSAGE,
    COLOMBIA_DEPARTMENTS,
    getCitiesByDepartment,
    isValidClientDocument,
    type Client,
    type CreateClient,
} from '@repo/shared';
import { AlertCircle, Check, ChevronsUpDown } from 'lucide-react';
import { cn } from '../../../../lib/utils';
import { DatePicker } from '../../../../components/ui/date-picker';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '../../../../components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '../../../../components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { codeFromName } from '../../../../lib/code-from-name';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Switch } from '../../../../components/ui/switch';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { useHasModule } from '../../../../lib/permissions';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { OnlineButton } from '@/components/OnlineButton';

export const clientsQueryKey = ['clients'] as const;

const DOCUMENT_VALIDATION_EXEMPT_CODES = new Set(['1']);

const COUNTRY_NAMES = [
    'Colombia',
    'Argentina',
    'Bolivia',
    'Brasil',
    'Chile',
    'Costa Rica',
    'Ecuador',
    'El Salvador',
    'España',
    'Estados Unidos',
    'Guatemala',
    'Honduras',
    'México',
    'Nicaragua',
    'Panamá',
    'Paraguay',
    'Perú',
    'República Dominicana',
    'Uruguay',
    'Venezuela',
];

const CREDIT_STATUS_LABELS: Record<string, string> = {
    AL_DIA: 'Al día',
    'AL DIA': 'Al día',
    EN_MORA: 'En mora',
    VENCIDA: 'Vencida',
    SUSPENDIDO: 'Suspendido',
};

function normalizeText(value: string) {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

type SearchOption = { value: string; label: string };

function SearchSelect({
    id,
    value,
    onChange,
    options,
    placeholder,
    searchPlaceholder,
    disabled,
}: {
    id: string;
    value: string;
    onChange: (value: string) => void;
    options: SearchOption[];
    placeholder: string;
    searchPlaceholder: string;
    disabled?: boolean;
}) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const normalizedSearch = normalizeText(search);
    const selected = options.find((option) => option.value === value);
    const filtered = normalizedSearch
        ? options.filter((option) => normalizeText(option.label).includes(normalizedSearch))
        : options;
    return (
        <Popover
            open={open}
            onOpenChange={(next) => {
                setOpen(next);
                if (!next) setSearch('');
            }}
        >
            <PopoverTrigger asChild>
                <Button
                    id={id}
                    type="button"
                    variant="outline"
                    role="combobox"
                    aria-expanded={open}
                    disabled={disabled}
                    className="w-full min-w-0 justify-between gap-2 font-normal"
                >
                    <span className={cn('truncate', !value && 'text-muted-foreground')}>
                        {value ? (selected?.label ?? value) : placeholder}
                    </span>
                    <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent
                className="w-(--radix-popover-trigger-width) min-w-64 p-0"
                align="start"
            >
                <Command shouldFilter={false}>
                    <CommandInput
                        placeholder={searchPlaceholder}
                        value={search}
                        onValueChange={setSearch}
                    />
                    <CommandList className="max-h-64">
                        {filtered.length === 0 && <CommandEmpty>Sin resultados.</CommandEmpty>}
                        <CommandGroup>
                            {filtered.slice(0, 200).map((option) => (
                                <CommandItem
                                    key={option.value}
                                    value={option.value}
                                    onSelect={() => {
                                        onChange(option.value);
                                        setOpen(false);
                                        setSearch('');
                                    }}
                                >
                                    <Check
                                        className={cn(
                                            'size-3.5 shrink-0',
                                            option.value === value ? 'opacity-100' : 'opacity-0',
                                        )}
                                    />
                                    <span className="truncate">{option.label}</span>
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    );
}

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
    onDone,
}: {
    client?: Client;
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

    const departmentOptions = useMemo<SearchOption[]>(() => {
        const base = COLOMBIA_DEPARTMENTS.map((department) => ({
            value: department,
            label: department,
        }));
        if (
            form.deparment &&
            !base.some((option) => normalizeText(option.value) === normalizeText(form.deparment))
        ) {
            base.unshift({ value: form.deparment, label: form.deparment });
        }
        return base;
    }, [form.deparment]);

    const matchedDepartment =
        COLOMBIA_DEPARTMENTS.find(
            (department) => normalizeText(department) === normalizeText(form.deparment),
        ) ?? form.deparment;

    const cityOptions = useMemo<SearchOption[]>(() => {
        const base = getCitiesByDepartment(matchedDepartment).map((city) => ({
            value: city,
            label: city,
        }));
        if (form.city && !base.some((option) => normalizeText(option.value) === normalizeText(form.city))) {
            base.unshift({ value: form.city, label: form.city });
        }
        return base;
    }, [matchedDepartment, form.city]);

    const countryOptions = useMemo<SearchOption[]>(() => {
        const base = COUNTRY_NAMES.map((country) => ({ value: country, label: country }));
        if (form.country && !base.some((option) => normalizeText(option.value) === normalizeText(form.country))) {
            base.unshift({ value: form.country, label: form.country });
        }
        return base;
    }, [form.country]);

    const creditStatusOptions = useMemo<SearchOption[]>(() => {
        const base = Object.entries(CREDIT_STATUS_LABELS)
            .filter(([value]) => value !== 'AL DIA')
            .map(([value, label]) => ({ value, label }));
        if (form.creditStatus && !base.some((option) => option.value === form.creditStatus)) {
            base.unshift({
                value: form.creditStatus,
                label: CREDIT_STATUS_LABELS[form.creditStatus] ?? form.creditStatus,
            });
        }
        return base;
    }, [form.creditStatus]);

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
            <DialogHeader className="shrink-0 border-b border-border px-5 py-4 pr-12">
                <DialogTitle>{client ? 'Editar cliente' : 'Crear cliente'}</DialogTitle>
                <DialogDescription>
                    {client ? 'Modifica los datos del cliente.' : 'Completa los datos para crear un cliente.'}
                </DialogDescription>
            </DialogHeader>
            <form
                onSubmit={handleSubmit}
                className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-5"
            >
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo guardar el cliente.'}
                        </AlertDescription>
                    </Alert>
                )}

                <section className="flex flex-col gap-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Identificación
                    </h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="client-code">Código</Label>
                            <Input
                                id="client-code"
                                required
                                placeholder="Ej. CLI-001"
                                className="font-mono text-xs"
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
                                onChange={(e) => {
                                    const name = e.target.value;
                                    setForm((prev) => ({ ...prev, name, code: codeFromName(name) }));
                                }}
                            />
                        </div>
                    </div>
                </section>

                <section className="flex flex-col gap-3 border-t border-border pt-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Contacto
                    </h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="client-phone">Teléfono</Label>
                            <Input
                                id="client-phone"
                                placeholder="Ej. +57 300 123 4567"
                                value={form.phone ?? ''}
                                onChange={(e) => setForm({ ...form, phone: e.target.value || null })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-contact">Contacto</Label>
                            <Input
                                id="client-contact"
                                placeholder="Nombre de la persona de contacto"
                                value={form.contact}
                                onChange={(e) => setForm({ ...form, contact: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-email">Correo de inicio de sesión</Label>
                            <Input
                                id="client-email"
                                type="email"
                                placeholder="cliente@empresa.com"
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
                                placeholder="facturacion@empresa.com"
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
                                placeholder="Dirección principal"
                                value={form.address ?? ''}
                                onChange={(e) => setForm({ ...form, address: e.target.value || null })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-deparment">Departamento</Label>
                            <SearchSelect
                                id="client-deparment"
                                value={form.deparment}
                                onChange={(value) =>
                                    setForm((prev) => ({ ...prev, deparment: value, city: '' }))
                                }
                                options={departmentOptions}
                                placeholder="Selecciona un departamento"
                                searchPlaceholder="Buscar departamento…"
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-city">Ciudad</Label>
                            <SearchSelect
                                id="client-city"
                                value={form.city}
                                onChange={(value) => setForm((prev) => ({ ...prev, city: value }))}
                                options={cityOptions}
                                placeholder={
                                    form.deparment
                                        ? 'Selecciona una ciudad'
                                        : 'Selecciona un departamento primero'
                                }
                                searchPlaceholder="Buscar ciudad…"
                                disabled={!form.deparment && !form.city}
                            />
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="client-country">País</Label>
                            <SearchSelect
                                id="client-country"
                                value={form.country}
                                onChange={(value) => setForm((prev) => ({ ...prev, country: value }))}
                                options={countryOptions}
                                placeholder="Selecciona un país"
                                searchPlaceholder="Buscar país…"
                            />
                        </div>
                    </div>
                </section>

                <section className="flex flex-col gap-3 border-t border-border pt-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Comercial
                    </h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="client-credit-status">Estado de cartera</Label>
                            <Select
                                value={form.creditStatus}
                                onValueChange={(value) => setForm({ ...form, creditStatus: value })}
                            >
                                <SelectTrigger id="client-credit-status" className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {creditStatusOptions.map((option) => (
                                        <SelectItem key={option.value} value={option.value}>
                                            {option.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-economic-activity">Actividad económica</Label>
                            <Input
                                id="client-economic-activity"
                                placeholder="Ej. Comercio al por mayor y al por menor"
                                value={form.economicActivity}
                                onChange={(e) => setForm({ ...form, economicActivity: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-admission-date">Fecha de admisión</Label>
                            <DatePicker
                                id="client-admission-date"
                                value={form.admissionDate || null}
                                onChange={(value) =>
                                    setForm((prev) => ({ ...prev, admissionDate: value ?? '' }))
                                }
                                placeholder="Selecciona una fecha"
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="client-days-delinquent">Días en mora</Label>
                            <div className="relative">
                                <Input
                                    id="client-days-delinquent"
                                    type="number"
                                    min={0}
                                    className="pr-12"
                                    value={form.daysDelinquent}
                                    onChange={(e) =>
                                        setForm({ ...form, daysDelinquent: Number(e.target.value) })
                                    }
                                />
                                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                                    días
                                </span>
                            </div>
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
                    </div>
                </section>

                <section className="flex flex-col gap-3 border-t border-border pt-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Legal / ambiental
                    </h3>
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

                <section className="flex flex-col gap-3 border-t border-border pt-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Opciones
                    </h3>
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
                            <div
                                key={id}
                                className="flex items-center justify-between gap-4 rounded-lg border border-border px-3 py-2.5"
                            >
                                <Label htmlFor={id} className="font-normal">
                                    {label}
                                </Label>
                                <Switch
                                    id={id}
                                    checked={form[key] ?? false}
                                    onCheckedChange={(checked) =>
                                        setForm({ ...form, [key]: checked })
                                    }
                                />
                            </div>
                        ))}
                    </div>
                </section>

                <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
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
