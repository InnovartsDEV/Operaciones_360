import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    INTEGRATION_SECRET_MASK,
    TEMPLATE_ENGINE_OPERATIONS,
    TEMPLATE_ENGINE_OPERATION_LABELS,
    type SiesaSettings,
    type TemplateEngineAvailableTemplate,
    type TemplateEngineOperation,
    type TemplateEngineSelectedTemplate,
    type TemplateEngineSettings,
    type TemplateEngineTestResult,
    type UpdateSiesaSettings,
    type UpdateTemplateEngineSettings,
} from '@repo/shared';
import { AlertCircle, CheckCircle2, Copy, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, type ApiError } from '../../../../lib/api-client';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { Checkbox } from '../../../../components/ui/checkbox';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../../../components/ui/tabs';

type OrganizationRef = { id: string; name: string; slug: string };

const siesaKey = (id: string) => ['admin-integration-siesa', id] as const;
const templatesKey = (id: string) => ['admin-integration-template-engine', id] as const;

function Field({
    id,
    label,
    hint,
    children,
}: {
    id: string;
    label: string;
    hint?: string;
    children: React.ReactNode;
}) {
    return (
        <div className="grid min-w-0 gap-2">
            <Label htmlFor={id}>{label}</Label>
            {children}
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
    );
}

function SiesaTab({ organization }: { organization: OrganizationRef }) {
    const { data, isPending, error } = useQuery({
        queryKey: siesaKey(organization.id),
        queryFn: () =>
            apiClient.get<SiesaSettings>(`/api/admin/organizations/${organization.id}/integrations/siesa`),
    });
    if (isPending) return <Skeleton className="h-64 w-full" />;
    if (error || !data) {
        return (
            <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>{(error as ApiError | null)?.message ?? 'No se pudo cargar Siesa.'}</AlertDescription>
            </Alert>
        );
    }
    return <SiesaFields organization={organization} initial={data} />;
}

function SiesaFields({ organization, initial }: { organization: OrganizationRef; initial: SiesaSettings }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [form, setForm] = useState({
        enabled: initial.enabled,
        baseUrl: initial.baseUrl ?? '',
        idCompania: initial.idCompania ?? '',
        conniKey: '',
        conniToken: '',
        clientsQueryDescription: initial.clientsQueryDescription,
        accountStatementQueryDescription: initial.accountStatementQueryDescription,
        clientNitField: initial.clientNitField ?? '',
        timeoutMs: String(initial.timeoutMs),
    });
    const set = (key: keyof typeof form, value: string | boolean) => setForm((current) => ({ ...current, [key]: value }));

    const save = useMutation({
        mutationFn: () => {
            const body: UpdateSiesaSettings = {
                enabled: form.enabled,
                baseUrl: form.baseUrl.trim() || null,
                idCompania: form.idCompania.trim() || null,
                clientsQueryDescription: form.clientsQueryDescription.trim() || null,
                accountStatementQueryDescription: form.accountStatementQueryDescription.trim() || null,
                clientNitField: form.clientNitField.trim() || null,
                timeoutMs: Number(form.timeoutMs) || undefined,
                ...(form.conniKey.trim() ? { conniKey: form.conniKey.trim() } : {}),
                ...(form.conniToken.trim() ? { conniToken: form.conniToken.trim() } : {}),
            };
            return apiClient.put<SiesaSettings>(`/api/admin/organizations/${organization.id}/integrations/siesa`, body);
        },
        onSuccess: (next) => {
            queryClient.setQueryData(siesaKey(organization.id), next);
            setForm((current) => ({ ...current, conniKey: '', conniToken: '' }));
            toast.success('Configuración de Siesa guardada.');
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate();
    }

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {save.error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>{(save.error as ApiError).message ?? 'No se pudo guardar.'}</AlertDescription>
                </Alert>
            )}
            <div className="flex items-start gap-3">
                <Checkbox
                    id="siesa-enabled"
                    className="mt-0.5"
                    checked={form.enabled}
                    onCheckedChange={(value) => set('enabled', value === true)}
                />
                <div className="grid gap-1">
                    <Label htmlFor="siesa-enabled">Siesa conectado</Label>
                    <p className="text-sm text-muted-foreground">
                        Sincroniza clientes y consulta cartera con el Siesa de esta empresa.
                    </p>
                </div>
            </div>
            <Field id="siesa-url" label="URL de consultas">
                <Input
                    id="siesa-url"
                    placeholder="https://…/EjecutarConsulta"
                    value={form.baseUrl}
                    onChange={(e) => set('baseUrl', e.target.value)}
                />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
                <Field id="siesa-company" label="Compañía (idCompania)">
                    <Input id="siesa-company" value={form.idCompania} onChange={(e) => set('idCompania', e.target.value)} />
                </Field>
                <Field id="siesa-timeout" label="Tiempo de espera (ms)">
                    <Input
                        id="siesa-timeout"
                        inputMode="numeric"
                        value={form.timeoutMs}
                        onChange={(e) => set('timeoutMs', e.target.value)}
                    />
                </Field>
                <Field
                    id="siesa-key"
                    label="ConniKey"
                    hint={initial.conniKey ? 'Guardada. Escribe una nueva solo para cambiarla.' : 'Sin guardar.'}
                >
                    <Input
                        id="siesa-key"
                        type="password"
                        autoComplete="off"
                        placeholder={initial.conniKey ? INTEGRATION_SECRET_MASK : ''}
                        value={form.conniKey}
                        onChange={(e) => set('conniKey', e.target.value)}
                    />
                </Field>
                <Field
                    id="siesa-token"
                    label="ConniToken"
                    hint={initial.conniToken ? 'Guardado. Escribe uno nuevo solo para cambiarlo.' : 'Sin guardar.'}
                >
                    <Input
                        id="siesa-token"
                        type="password"
                        autoComplete="off"
                        placeholder={initial.conniToken ? INTEGRATION_SECRET_MASK : ''}
                        value={form.conniToken}
                        onChange={(e) => set('conniToken', e.target.value)}
                    />
                </Field>
                <Field id="siesa-clients" label="Consulta de clientes">
                    <Input
                        id="siesa-clients"
                        value={form.clientsQueryDescription}
                        onChange={(e) => set('clientsQueryDescription', e.target.value)}
                    />
                </Field>
                <Field id="siesa-statement" label="Consulta de estado de cuenta">
                    <Input
                        id="siesa-statement"
                        value={form.accountStatementQueryDescription}
                        onChange={(e) => set('accountStatementQueryDescription', e.target.value)}
                    />
                </Field>
            </div>
            <Field id="siesa-nit" label="Campo del NIT (opcional)" hint="Columna de la consulta de clientes que trae el NIT.">
                <Input id="siesa-nit" value={form.clientNitField} onChange={(e) => set('clientNitField', e.target.value)} />
            </Field>
            <div className="flex justify-end">
                <Button type="submit" disabled={save.isPending || !isOnline}>
                    {save.isPending ? 'Guardando…' : 'Guardar Siesa'}
                </Button>
            </div>
        </form>
    );
}

function TemplatesTab({ organization }: { organization: OrganizationRef }) {
    const { data, isPending, error } = useQuery({
        queryKey: templatesKey(organization.id),
        queryFn: () =>
            apiClient.get<TemplateEngineSettings>(
                `/api/admin/organizations/${organization.id}/integrations/template-engine`,
            ),
    });
    if (isPending) return <Skeleton className="h-64 w-full" />;
    if (error || !data) {
        return (
            <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>
                    {(error as ApiError | null)?.message ?? 'No se pudo cargar la configuración de plantillas.'}
                </AlertDescription>
            </Alert>
        );
    }
    return <TemplateFields organization={organization} initial={data} />;
}

function TemplateFields({ organization, initial }: { organization: OrganizationRef; initial: TemplateEngineSettings }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const base = `/api/admin/organizations/${organization.id}/integrations/template-engine`;
    const [apiKey, setApiKey] = useState('');
    const [selected, setSelected] = useState<Record<TemplateEngineOperation, TemplateEngineSelectedTemplate | null>>(
        initial.templates,
    );
    const [available, setAvailable] = useState<TemplateEngineAvailableTemplate[] | null>(null);
    const [results, setResults] = useState<TemplateEngineTestResult[] | null>(null);

    const load = useMutation({
        mutationFn: () =>
            apiClient.post<TemplateEngineAvailableTemplate[]>(`${base}/templates`, apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        onSuccess: (list) => setAvailable(list),
    });

    const save = useMutation({
        mutationFn: () => {
            const body: UpdateTemplateEngineSettings = {
                ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
                templates: selected,
            };
            return apiClient.put<TemplateEngineSettings>(base, body);
        },
        onSuccess: (next) => {
            queryClient.setQueryData(templatesKey(organization.id), next);
            setApiKey('');
            setResults(null);
            toast.success('Plantillas guardadas.');
        },
    });

    const test = useMutation({
        mutationFn: () => apiClient.post<TemplateEngineTestResult[]>(`${base}/test`, {}),
        onSuccess: (list) => setResults(list),
    });

    const options = (operation: TemplateEngineOperation) => {
        const current = selected[operation];
        const list = available ?? [];
        return current && !list.some((template) => template.id === current.templateId)
            ? [{ id: current.templateId, code: current.code, name: current.name ?? current.templateId, publishedVersion: null }, ...list]
            : list;
    };

    function choose(operation: TemplateEngineOperation, templateId: string) {
        const template = options(operation).find((entry) => entry.id === templateId);
        setSelected((current) => ({
            ...current,
            [operation]: template
                ? { templateId: template.id, code: template.code, name: template.name, serie: current[operation]?.serie ?? null }
                : null,
        }));
    }

    function setSerie(operation: TemplateEngineOperation, serie: string) {
        setSelected((current) =>
            current[operation] ? { ...current, [operation]: { ...current[operation]!, serie: serie || null } } : current,
        );
    }

    const failure = (load.error ?? save.error ?? test.error) as ApiError | null;

    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                save.mutate();
            }}
            className="flex flex-col gap-4"
        >
            {failure && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>{failure.message ?? 'No se pudo completar la acción.'}</AlertDescription>
                </Alert>
            )}
            <Field
                id="te-key"
                label="Llave del motor de plantillas"
                hint={
                    initial.apiKey
                        ? 'Guardada. Escribe una nueva solo para cambiarla. La entrega el administrador del motor (aplicación externa de esta empresa).'
                        : 'La entrega el administrador del motor: cada empresa tiene su propia aplicación externa y solo ve sus plantillas.'
                }
            >
                <div className="flex gap-2">
                    <Input
                        id="te-key"
                        type="password"
                        autoComplete="off"
                        placeholder={initial.apiKey ? INTEGRATION_SECRET_MASK : ''}
                        value={apiKey}
                        onChange={(e) => setApiKey(e.target.value)}
                    />
                    <Button
                        type="button"
                        variant="outline"
                        disabled={load.isPending || !isOnline || (!apiKey.trim() && !initial.apiKey)}
                        onClick={() => load.mutate()}
                    >
                        {load.isPending ? 'Cargando…' : 'Cargar plantillas'}
                    </Button>
                </div>
            </Field>
            {available && available.length === 0 && (
                <p className="text-sm text-muted-foreground">
                    Esta llave no tiene plantillas asociadas en el motor. Pide que las asocien a la aplicación.
                </p>
            )}
            {TEMPLATE_ENGINE_OPERATIONS.map((operation) => (
                <div key={operation} className="grid min-w-0 gap-2 rounded-md border border-border p-3 sm:grid-cols-[minmax(0,1fr)_8rem] sm:gap-3">
                    <Field id={`te-${operation}`} label={TEMPLATE_ENGINE_OPERATION_LABELS[operation]}>
                        <select
                            id={`te-${operation}`}
                            className="h-9 w-full min-w-0 truncate rounded-md border border-input bg-transparent px-3 text-sm"
                            value={selected[operation]?.templateId ?? ''}
                            onChange={(e) => choose(operation, e.target.value)}
                        >
                            <option value="">Sin elegir</option>
                            {options(operation).map((template) => (
                                <option key={template.id} value={template.id}>
                                    {template.name}
                                    {template.code ? ` (${template.code})` : ''}
                                    {template.publishedVersion ? ` · v${template.publishedVersion}` : ''}
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field id={`te-serie-${operation}`} label="Serie">
                        <Input
                            id={`te-serie-${operation}`}
                            placeholder="COT-"
                            disabled={!selected[operation]}
                            value={selected[operation]?.serie ?? ''}
                            onChange={(e) => setSerie(operation, e.target.value)}
                        />
                    </Field>
                </div>
            ))}
            {results && (
                <ul className="grid gap-2">
                    {results.map((result) => (
                        <li key={result.operation} className="flex items-start gap-2 text-sm">
                            {result.valid ? (
                                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                            ) : (
                                <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
                            )}
                            <span>
                                <span className="font-medium">{TEMPLATE_ENGINE_OPERATION_LABELS[result.operation]}:</span>{' '}
                                {result.valid
                                    ? `lista${result.numbering === 'CONTRATO' ? ' (el número viene en el contrato)' : ''}.`
                                    : result.message}
                            </span>
                        </li>
                    ))}
                    <li className="text-xs text-muted-foreground">
                        Para revisar el contenido completo, previsualiza una cotización: allí se valida contra cada plantilla.
                    </li>
                </ul>
            )}
            <div className="flex flex-wrap justify-end gap-2">
                <Button
                    type="button"
                    variant="outline"
                    disabled={test.isPending || !isOnline || !initial.apiKey}
                    onClick={() => test.mutate()}
                >
                    {test.isPending ? 'Probando…' : 'Probar lo guardado'}
                </Button>
                <Button type="submit" disabled={save.isPending || !isOnline}>
                    {save.isPending ? 'Guardando…' : 'Guardar plantillas'}
                </Button>
            </div>
        </form>
    );
}

function PortalTab({ organization }: { organization: OrganizationRef }) {
    const link = `${window.location.origin}/portal/registro/${organization.slug}`;
    return (
        <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
                Comparte este enlace para que los clientes de {organization.name} creen su cuenta en el portal. Funciona
                mientras la empresa tenga Portal de clientes prendido.
            </p>
            <div className="flex gap-2">
                <Input readOnly value={link} aria-label="Enlace de registro de clientes" />
                <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                        void navigator.clipboard.writeText(link);
                        toast.success('Enlace copiado.');
                    }}
                >
                    <Copy />
                    Copiar
                </Button>
            </div>
        </div>
    );
}

export function OrganizationIntegrationsForm({ organization }: { organization: OrganizationRef }) {
    return (
        <>
            <DialogHeader>
                <DialogTitle>Integraciones de {organization.name}</DialogTitle>
                <DialogDescription>
                    Conexiones propias de esta empresa. Las credenciales se guardan cifradas y nunca se muestran.
                </DialogDescription>
            </DialogHeader>
            <Tabs defaultValue="templates">
                <TabsList>
                    <TabsTrigger value="templates">Plantillas</TabsTrigger>
                    <TabsTrigger value="siesa">Siesa</TabsTrigger>
                    <TabsTrigger value="portal">Portal</TabsTrigger>
                </TabsList>
                <TabsContent value="templates" className="pt-4">
                    <TemplatesTab organization={organization} />
                </TabsContent>
                <TabsContent value="siesa" className="pt-4">
                    <SiesaTab organization={organization} />
                </TabsContent>
                <TabsContent value="portal" className="pt-4">
                    <PortalTab organization={organization} />
                </TabsContent>
            </Tabs>
        </>
    );
}
