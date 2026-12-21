import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    TICKET_FIELD_KEYS,
    businessTerms,
    ticketSettingsSchema,
    type OrganizationBranding,
    type TicketFieldKey,
    type TicketHeaderSettings,
    type TicketSettings,
} from '@repo/shared';
import { AlertCircle, Building2, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, type ApiError } from '../../../../lib/api-client';
import { authClient } from '../../../../lib/auth-client';
import { usePermissions } from '../../../../lib/permissions';
import { isOrgAdmin } from '../../../../lib/roles';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { useOrganizationName } from '../../../../lib/organization-name';
import {
    organizationBrandingQueryKey,
    useOrganizationBranding,
} from '../../../../lib/org-branding';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Textarea } from '../../../../components/ui/textarea';
import {
    organizationSettingsQueryKey,
    previewTicketSettings,
    useOrganizationSettings,
} from '../api/organization-settings';
import { TicketPreview } from './TicketPreview';

const LOGO_MIME_TYPES = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'];
const LOGO_MAX_BYTES = 500_000;

const HEADER_FIELDS: {
    key: keyof TicketHeaderSettings;
    label: string;
    placeholder: string;
}[] = [
    { key: 'legalName', label: 'Razón social', placeholder: 'Empresa S.A.S.' },
    { key: 'taxId', label: 'NIT', placeholder: 'NIT 900.000.000-0' },
    { key: 'facilityName', label: 'Planta o sede', placeholder: 'Planta principal' },
    { key: 'address', label: 'Dirección', placeholder: 'Calle 1 # 2-3, Ciudad' },
    { key: 'phone', label: 'Teléfono', placeholder: 'Tel : 300 000 0000' },
];

const FIELD_LABELS: Record<TicketFieldKey, string> = {
    client: 'Cliente',
    nit: 'NIT',
    generator: 'Generador (solo con Residuos)',
    plate: 'Placa',
    weights: 'Pesos (peso 1, peso 2 y neto)',
    netWeightMethod: 'Método de peso neto',
    allocation: 'Reparto neto',
    vehicleType: 'Tipo de vehículo',
    capacity: 'Capacidad',
    driver: 'Conductor',
    product: 'Producto',
    entryType: 'Tipo de ingreso',
    origin: 'Origen',
    destination: 'Destino',
    note: 'Nota',
};

function openPdf(blob: Blob) {
    const url = URL.createObjectURL(blob);
    if (window.open(url, '_blank') !== null) {
        window.setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
        return;
    }
    toast.info('El navegador bloqueó la ventana del tiquete.', {
        action: { label: 'Abrir tiquete', onClick: () => window.open(url, '_blank') },
        duration: 15_000,
    });
}

export function TicketSettingsForm() {
    const { data, isPending, error } = useOrganizationSettings('TICKET');

    if (isPending) {
        return (
            <div className="flex flex-col gap-3">
                <Skeleton className="h-40 w-full" />
                <Skeleton className="h-40 w-full" />
            </div>
        );
    }
    if (error || !data) {
        return (
            <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>
                    {(error as ApiError | null)?.message ?? 'No se pudieron cargar los ajustes del tiquete.'}
                </AlertDescription>
            </Alert>
        );
    }
    return <TicketSettingsFields initial={data} />;
}

function TicketSettingsFields({ initial }: { initial: TicketSettings }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const { can, hasModule, isSuperAdmin, role } = usePermissions();
    const organizationName = useOrganizationName();
    const { data: activeOrganization } = authClient.useActiveOrganization();
    const organizationId = activeOrganization?.id;
    const branding = useOrganizationBranding();
    const update = useMutation({
        mutationFn: async (config: TicketSettings) => {
            const next = await apiClient.put<TicketSettings>('/api/organization/settings/ticket', config);
            let savedBranding: OrganizationBranding | null = null;
            if (canEditLogo && logoChanged) {
                savedBranding = await apiClient.patch<OrganizationBranding>('/api/organization/branding', {
                    logoUrl: logoDraft ?? null,
                });
            }
            return { next, savedBranding };
        },
        onSuccess: ({ next, savedBranding }) => {
            queryClient.setQueryData(organizationSettingsQueryKey('TICKET'), next);
            if (savedBranding && organizationId) {
                queryClient.setQueryData(organizationBrandingQueryKey(organizationId), savedBranding);
                authClient.$store.notify('$activeOrgSignal');
                authClient.$store.notify('$listOrg');
                setLogoDraft(undefined);
                toast.success('Tiquete y logo guardados.');
                return;
            }
            toast.success('Tiquete guardado.');
        },
    });
    const preview = useMutation({
        mutationFn: previewTicketSettings,
        onSuccess: (blob) => openPdf(blob),
    });
    const [form, setForm] = useState<TicketSettings>(initial);
    const [error, setError] = useState<string | null>(null);
    const [logoDraft, setLogoDraft] = useState<string | null | undefined>(undefined);
    const [logoError, setLogoError] = useState<string | null>(null);
    const logoInputRef = useRef<HTMLInputElement>(null);
    const canUpdate = can('organizationSettings', 'updateTicket');
    const canEditLogo = isSuperAdmin || isOrgAdmin(role);
    const terms = businessTerms(hasModule('WASTE'));
    const disabled = !canUpdate || update.isPending;
    const savedLogo = branding.data?.logoUrl ?? null;
    const logoUrl = logoDraft === undefined ? savedLogo : logoDraft;
    const logoChanged = logoDraft !== undefined && logoDraft !== savedLogo;

    function setHeader(key: keyof TicketHeaderSettings, value: string) {
        setForm((current) => ({
            ...current,
            header: { ...current.header, [key]: value },
        }));
    }

    function setField(key: TicketFieldKey, checked: boolean) {
        setForm((current) => ({
            ...current,
            fields: { ...current.fields, [key]: checked },
        }));
    }

    function setText(key: keyof TicketSettings['texts'], value: string) {
        setForm((current) => ({
            ...current,
            texts: { ...current.texts, [key]: value },
        }));
    }

    function handleLogoFile(file: File) {
        setLogoError(null);
        if (!LOGO_MIME_TYPES.includes(file.type)) {
            setLogoError('Formato no soportado. Usa PNG, JPG, SVG o WebP.');
            return;
        }
        if (file.size > LOGO_MAX_BYTES) {
            setLogoError('El logo no puede pesar más de 500 KB.');
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') setLogoDraft(reader.result);
        };
        reader.onerror = () => setLogoError('No se pudo leer el archivo del logo.');
        reader.readAsDataURL(file);
    }

    function parsedForm(): TicketSettings | null {
        const header = Object.fromEntries(
            Object.entries(form.header).map(([key, value]) => [key, value?.trim() ? value.trim() : null]),
        ) as TicketHeaderSettings;
        const footerNote = form.texts.footerNote?.trim() ? form.texts.footerNote.trim() : null;
        const parsed = ticketSettingsSchema.safeParse({
            header,
            fields: form.fields,
            texts: { ...form.texts, footerNote },
        });
        if (!parsed.success) {
            setError(parsed.error.issues[0]?.message ?? 'Revisa la configuración del tiquete.');
            return null;
        }
        setError(null);
        return parsed.data;
    }

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        const parsed = parsedForm();
        if (!parsed) return;
        update.mutate(parsed);
    }

    function handlePreview() {
        const parsed = parsedForm();
        if (!parsed) return;
        preview.mutate(parsed);
    }

    const errorMessage =
        error ??
        (update.error as ApiError | null)?.message ??
        (preview.error as ApiError | null)?.message ??
        null;

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {errorMessage && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>{errorMessage}</AlertDescription>
                </Alert>
            )}
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] xl:gap-6">
                <div className="flex min-w-0 flex-col gap-4">
                    <section className="flex flex-col gap-4 rounded-lg border border-border p-4">
                        <div>
                            <h2 className="text-sm font-medium text-foreground">Logo de la empresa</h2>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                Aparece arriba del tiquete y también se usa en correos y portales. Para el PDF usa PNG o
                                JPG de hasta 500 KB.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-4">
                            <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/40">
                                {logoUrl ? (
                                    <img src={logoUrl} alt="Logo de la empresa" className="size-full object-contain" />
                                ) : (
                                    <Building2 className="size-6 text-muted-foreground" aria-hidden="true" />
                                )}
                            </div>
                            {canEditLogo ? (
                                <>
                                    <input
                                        ref={logoInputRef}
                                        type="file"
                                        accept={LOGO_MIME_TYPES.join(',')}
                                        className="hidden"
                                        onChange={(event) => {
                                            const file = event.target.files?.[0];
                                            event.target.value = '';
                                            if (file) handleLogoFile(file);
                                        }}
                                    />
                                    <div className="flex flex-col gap-2">
                                        <div className="flex flex-wrap gap-2">
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                disabled={disabled || !isOnline}
                                                onClick={() => logoInputRef.current?.click()}
                                            >
                                                <Upload />
                                                {logoUrl ? 'Reemplazar logo' : 'Cargar logo'}
                                            </Button>
                                            {logoUrl && (
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    disabled={disabled || !isOnline}
                                                    onClick={() => {
                                                        setLogoError(null);
                                                        setLogoDraft(null);
                                                    }}
                                                >
                                                    <Trash2 />
                                                    Quitar
                                                </Button>
                                            )}
                                        </div>
                                        {logoChanged && (
                                            <span className="text-xs text-muted-foreground">
                                                Logo sin guardar. Se aplicará al guardar el tiquete.
                                            </span>
                                        )}
                                        {logoError && <span className="text-xs text-destructive">{logoError}</span>}
                                    </div>
                                </>
                            ) : (
                                <p className="text-xs text-muted-foreground">
                                    Solo un administrador de la organización puede cambiar el logo.
                                </p>
                            )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                            El tiquete impreso solo muestra logos PNG o JPG; SVG y WebP se ven en la aplicación pero no en
                            el PDF.
                        </p>
                    </section>
                    <section className="flex flex-col gap-4 rounded-lg border border-border p-4">
                        <div>
                            <h2 className="text-sm font-medium text-foreground">Encabezado</h2>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                Datos de la empresa que se imprimen arriba del tiquete de báscula. Si dejas la razón
                                social o el NIT vacíos, se usan el nombre y el NIT de la organización.
                            </p>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            {HEADER_FIELDS.map((field) => (
                                <div key={field.key} className="grid gap-2">
                                    <Label htmlFor={`ticket-header-${field.key}`}>{field.label}</Label>
                                    <Input
                                        id={`ticket-header-${field.key}`}
                                        placeholder={field.key === 'legalName' ? organizationName : field.placeholder}
                                        autoComplete="off"
                                        maxLength={200}
                                        disabled={disabled}
                                        value={form.header[field.key] ?? ''}
                                        onChange={(event) => setHeader(field.key, event.target.value)}
                                    />
                                </div>
                            ))}
                        </div>
                    </section>
                    <section className="flex flex-col gap-4 rounded-lg border border-border p-4">
                        <div>
                            <h2 className="text-sm font-medium text-foreground">Filas visibles</h2>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                Elige qué información aparece en el tiquete. El generador solo se muestra con el módulo
                                Residuos.
                            </p>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {TICKET_FIELD_KEYS.map((key) => (
                                <div key={key} className="flex items-center gap-2">
                                    <Checkbox
                                        id={`ticket-field-${key}`}
                                        checked={form.fields[key]}
                                        disabled={disabled}
                                        onCheckedChange={(checked) => setField(key, checked === true)}
                                    />
                                    <Label htmlFor={`ticket-field-${key}`} className="font-normal">
                                        {key === 'product' ? terms.itemTitle : FIELD_LABELS[key]}
                                    </Label>
                                </div>
                            ))}
                        </div>
                    </section>
                    <section className="flex flex-col gap-4 rounded-lg border border-border p-4">
                        <h2 className="text-sm font-medium text-foreground">Textos</h2>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="grid gap-2">
                                <Label htmlFor="ticket-text-stage-entry">Pesaje de entrada</Label>
                                <Input
                                    id="ticket-text-stage-entry"
                                    maxLength={100}
                                    disabled={disabled}
                                    value={form.texts.stageEntry}
                                    onChange={(event) => setText('stageEntry', event.target.value)}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="ticket-text-stage-exit">Pesaje completo</Label>
                                <Input
                                    id="ticket-text-stage-exit"
                                    maxLength={100}
                                    disabled={disabled}
                                    value={form.texts.stageExit}
                                    onChange={(event) => setText('stageExit', event.target.value)}
                                />
                            </div>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="ticket-text-qr">Texto del QR</Label>
                            <Input
                                id="ticket-text-qr"
                                maxLength={200}
                                disabled={disabled}
                                value={form.texts.qrCaption}
                                onChange={(event) => setText('qrCaption', event.target.value)}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="ticket-text-footer">Nota al final</Label>
                            <Textarea
                                id="ticket-text-footer"
                                maxLength={300}
                                disabled={disabled}
                                value={form.texts.footerNote ?? ''}
                                placeholder="Opcional"
                                onChange={(event) => setText('footerNote', event.target.value)}
                            />
                        </div>
                    </section>
                    {canUpdate && (
                        <div className="flex justify-end">
                            <Button type="submit" disabled={update.isPending || !isOnline}>
                                {update.isPending
                                    ? 'Guardando…'
                                    : logoChanged && canEditLogo
                                      ? 'Guardar tiquete y logo'
                                      : 'Guardar tiquete'}
                            </Button>
                        </div>
                    )}
                </div>
                <aside className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-20">
                    <div>
                        <h2 className="text-sm font-medium text-foreground">Vista previa del tiquete</h2>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                            Así se verá con la configuración actual. El PDF de ejemplo usa los cambios ya guardados.
                        </p>
                    </div>
                    <div className="flex justify-center rounded-xl border border-border bg-muted/40 p-4">
                        <TicketPreview
                            settings={form}
                            logoUrl={logoUrl}
                            wasteEnabled={terms.wasteEnabled}
                            organizationName={organizationName}
                        />
                    </div>
                    {canUpdate && (
                        <Button
                            type="button"
                            variant="outline"
                            className="w-full"
                            disabled={preview.isPending || !isOnline}
                            onClick={handlePreview}
                        >
                            {preview.isPending ? 'Generando…' : 'Ver tiquete de ejemplo en PDF'}
                        </Button>
                    )}
                </aside>
            </div>
        </form>
    );
}
