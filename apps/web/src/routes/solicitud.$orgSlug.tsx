import { useState, type FormEvent } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import type { CreateWasteRequest, Parameter, WasteRequest, WasteRequestDocument } from '@repo/shared';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { AlertCircle, CheckCircle2, FileUp } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { staggerContainer, fadeUp } from '../lib/motion';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Checkbox } from '../components/ui/checkbox';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card';
import { Skeleton } from '../components/ui/skeleton';

export const Route = createFileRoute('/solicitud/$orgSlug')({
    component: PublicWasteRequestPage,
});

type Catalogs = Record<keyof typeof WASTE_REQUEST_CATALOG_CODES, Parameter[]>;
type OrganizationInfo = { name: string; slug: string };

const emptyForm: CreateWasteRequest = {
    requesterDocumentTypeId: '',
    requesterDocumentNumber: '',
    requesterName: '',
    requesterEmail: '',
    requesterPhone: '',
    isPublicUtility: false,
    nuapCode: null,
    wasteTypeId: '',
    approximateQuantity: 0,
    measurementUnitId: '',
    requiresTransport: false,
    vehicleTypeId: null,
    pickupAddress: null,
    pickupFrequencyId: null,
    observations: null,
    dataProcessingAccepted: false,
    creditStudyAuthorized: false,
};

function PublicWasteRequestPage() {
    const { orgSlug } = Route.useParams();
    const base = `/api/public/waste-requests/${orgSlug}`;

    const organization = useQuery({
        queryKey: ['public-organization', orgSlug],
        queryFn: () => apiClient.get<OrganizationInfo>(base),
        retry: false,
    });
    const catalogs = useQuery({
        queryKey: ['public-catalogs', orgSlug],
        queryFn: () => apiClient.get<Catalogs>(`${base}/catalogs`),
        enabled: organization.isSuccess,
    });

    const [createdRequest, setCreatedRequest] = useState<WasteRequest | null>(null);
    const [documentsConfirmed, setDocumentsConfirmed] = useState(false);
    const needsDocuments = createdRequest?.clientId === null && !documentsConfirmed;

    return (
        <div className="flex min-h-svh flex-col items-center bg-background px-4 py-8 sm:py-12">
            <div className="flex w-full max-w-xl flex-col gap-6">
                <div className="flex flex-col items-center gap-2 text-center">
                    <img src="/Logo.png" alt="OPERATIONS 360" className="h-16 w-auto object-contain" />
                    {organization.data && (
                        <p className="text-sm text-muted-foreground">{organization.data.name}</p>
                    )}
                </div>

                {organization.isPending && <Skeleton className="h-64 w-full" />}

                {organization.isError && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            No encontramos esta organización. Verifica el enlace que te compartieron.
                        </AlertDescription>
                    </Alert>
                )}

                {organization.isSuccess && !createdRequest && catalogs.data && (
                    <RequestForm base={base} catalogs={catalogs.data} onCreated={setCreatedRequest} />
                )}

                {organization.isSuccess && !catalogs.data && !catalogs.isError && (
                    <Skeleton className="h-96 w-full" />
                )}

                {createdRequest && needsDocuments && catalogs.data && (
                    <NewClientDocuments
                        base={base}
                        wasteRequest={createdRequest}
                        requiredDocuments={catalogs.data.requiredDocument}
                        onFinished={() => setDocumentsConfirmed(true)}
                    />
                )}

                {createdRequest && !needsDocuments && <Confirmation folio={createdRequest.folio} />}
            </div>
        </div>
    );
}

function RequestForm({
    base,
    catalogs,
    onCreated,
}: {
    base: string;
    catalogs: Catalogs;
    onCreated: (wr: WasteRequest) => void;
}) {
    const [form, setForm] = useState<CreateWasteRequest>(emptyForm);

    const create = useMutation({
        mutationFn: () => apiClient.post<WasteRequest>(base, form),
        onSuccess: (result) => onCreated(result),
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        create.mutate();
    }

    return (
        <motion.div variants={staggerContainer} initial="hidden" animate="visible">
            <Card>
                <CardHeader>
                    <CardTitle>Nueva solicitud de recolección</CardTitle>
                    <CardDescription>
                        Completa tus datos y los del residuo que necesitas disponer o recolectar.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
                        {create.error && (
                            <Alert variant="destructive">
                                <AlertCircle />
                                <AlertDescription>
                                    {(create.error as ApiError).message ?? 'No se pudo enviar la solicitud.'}
                                </AlertDescription>
                            </Alert>
                        )}

                        <section className="flex flex-col gap-3">
                            <h3 className="text-sm font-medium text-muted-foreground">Datos del solicitante</h3>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="grid gap-2">
                                    <Label htmlFor="p-document-type">Tipo de documento</Label>
                                    <Select
                                        value={form.requesterDocumentTypeId || undefined}
                                        onValueChange={(value) => setForm({ ...form, requesterDocumentTypeId: value })}
                                    >
                                        <SelectTrigger id="p-document-type" className="w-full">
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
                                    <Label htmlFor="p-document-number">Número de documento</Label>
                                    <Input
                                        id="p-document-number"
                                        required
                                        value={form.requesterDocumentNumber}
                                        onChange={(e) => setForm({ ...form, requesterDocumentNumber: e.target.value })}
                                    />
                                </div>
                                <div className="grid gap-2 sm:col-span-2">
                                    <Label htmlFor="p-name">Razón social / Nombre</Label>
                                    <Input
                                        id="p-name"
                                        required
                                        value={form.requesterName}
                                        onChange={(e) => setForm({ ...form, requesterName: e.target.value })}
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="p-email">Correo electrónico</Label>
                                    <Input
                                        id="p-email"
                                        type="email"
                                        required
                                        value={form.requesterEmail}
                                        onChange={(e) => setForm({ ...form, requesterEmail: e.target.value })}
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="p-phone">Teléfono de contacto</Label>
                                    <Input
                                        id="p-phone"
                                        required
                                        value={form.requesterPhone}
                                        onChange={(e) => setForm({ ...form, requesterPhone: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                <Checkbox
                                    id="p-public-utility"
                                    checked={form.isPublicUtility}
                                    onCheckedChange={(checked) =>
                                        setForm({
                                            ...form,
                                            isPublicUtility: checked === true,
                                            nuapCode: checked === true ? form.nuapCode : null,
                                        })
                                    }
                                />
                                <Label htmlFor="p-public-utility" className="font-normal">
                                    Es empresa prestadora de servicios públicos
                                </Label>
                            </div>
                            {form.isPublicUtility && (
                                <div className="grid gap-2">
                                    <Label htmlFor="p-nuap">Código NUAP</Label>
                                    <Input
                                        id="p-nuap"
                                        required
                                        value={form.nuapCode ?? ''}
                                        onChange={(e) => setForm({ ...form, nuapCode: e.target.value || null })}
                                    />
                                </div>
                            )}
                        </section>

                        <section className="flex flex-col gap-3">
                            <h3 className="text-sm font-medium text-muted-foreground">Detalle del residuo</h3>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="grid gap-2">
                                    <Label htmlFor="p-waste-type">Tipo de residuo</Label>
                                    <Select
                                        value={form.wasteTypeId || undefined}
                                        onValueChange={(value) => setForm({ ...form, wasteTypeId: value })}
                                    >
                                        <SelectTrigger id="p-waste-type" className="w-full">
                                            <SelectValue placeholder="Selecciona" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {catalogs.wasteType.map((p) => (
                                                <SelectItem key={p.id} value={p.id}>
                                                    {p.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="p-vehicle-type">Tipo de vehículo requerido</Label>
                                    <Select
                                        value={form.vehicleTypeId ?? '__none__'}
                                        onValueChange={(value) =>
                                            setForm({ ...form, vehicleTypeId: value === '__none__' ? null : value })
                                        }
                                    >
                                        <SelectTrigger id="p-vehicle-type" className="w-full">
                                            <SelectValue placeholder="Selecciona" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="__none__">Sin especificar</SelectItem>
                                            {catalogs.vehicleType.map((p) => (
                                                <SelectItem key={p.id} value={p.id}>
                                                    {p.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="p-quantity">Cantidad aproximada</Label>
                                    <Input
                                        id="p-quantity"
                                        type="number"
                                        step="0.01"
                                        min={0}
                                        required
                                        value={form.approximateQuantity}
                                        onChange={(e) => setForm({ ...form, approximateQuantity: Number(e.target.value) })}
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="p-measurement-unit">Unidad de medida</Label>
                                    <Select
                                        value={form.measurementUnitId || undefined}
                                        onValueChange={(value) => setForm({ ...form, measurementUnitId: value })}
                                    >
                                        <SelectTrigger id="p-measurement-unit" className="w-full">
                                            <SelectValue placeholder="Selecciona" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {catalogs.measurementUnit.map((p) => (
                                                <SelectItem key={p.id} value={p.id}>
                                                    {p.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        </section>

                        <section className="flex flex-col gap-3">
                            <h3 className="text-sm font-medium text-muted-foreground">Transporte y recolección</h3>
                            <div className="flex items-center gap-2">
                                <Checkbox
                                    id="p-requires-transport"
                                    checked={form.requiresTransport}
                                    onCheckedChange={(checked) =>
                                        setForm({
                                            ...form,
                                            requiresTransport: checked === true,
                                            pickupAddress: checked === true ? form.pickupAddress : null,
                                            pickupFrequencyId: checked === true ? form.pickupFrequencyId : null,
                                        })
                                    }
                                />
                                <Label htmlFor="p-requires-transport" className="font-normal">
                                    Requiere que RCH transporte el residuo
                                </Label>
                            </div>
                            {form.requiresTransport && (
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div className="grid gap-2 sm:col-span-2">
                                        <Label htmlFor="p-pickup-address">Dirección de recolección</Label>
                                        <Input
                                            id="p-pickup-address"
                                            required
                                            value={form.pickupAddress ?? ''}
                                            onChange={(e) => setForm({ ...form, pickupAddress: e.target.value || null })}
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label htmlFor="p-pickup-frequency">Frecuencia de recolección</Label>
                                        <Select
                                            value={form.pickupFrequencyId ?? undefined}
                                            onValueChange={(value) => setForm({ ...form, pickupFrequencyId: value })}
                                        >
                                            <SelectTrigger id="p-pickup-frequency" className="w-full">
                                                <SelectValue placeholder="Selecciona" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {catalogs.pickupFrequency.map((p) => (
                                                    <SelectItem key={p.id} value={p.id}>
                                                        {p.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                            )}
                        </section>

                        <section className="flex flex-col gap-3">
                            <h3 className="text-sm font-medium text-muted-foreground">Observaciones</h3>
                            <Textarea
                                maxLength={1000}
                                value={form.observations ?? ''}
                                onChange={(e) => setForm({ ...form, observations: e.target.value || null })}
                                placeholder="Información adicional para la cotización (opcional)"
                            />
                        </section>

                        <section className="flex flex-col gap-3">
                            <div className="flex items-center gap-2">
                                <Checkbox
                                    id="p-credit-study"
                                    checked={form.creditStudyAuthorized}
                                    onCheckedChange={(checked) => setForm({ ...form, creditStudyAuthorized: checked === true })}
                                />
                                <Label htmlFor="p-credit-study" className="font-normal">
                                    Autorizo el estudio de crédito
                                </Label>
                            </div>
                            <div className="flex items-center gap-2">
                                <Checkbox
                                    id="p-data-processing"
                                    required
                                    checked={form.dataProcessingAccepted}
                                    onCheckedChange={(checked) => setForm({ ...form, dataProcessingAccepted: checked === true })}
                                />
                                <Label htmlFor="p-data-processing" className="font-normal">
                                    Acepto la Política de Tratamiento de Datos Personales
                                </Label>
                            </div>
                        </section>

                        <Button type="submit" size="lg" disabled={create.isPending || !form.dataProcessingAccepted}>
                            {create.isPending ? 'Enviando…' : 'Enviar solicitud'}
                        </Button>
                    </form>
                </CardContent>
            </Card>
        </motion.div>
    );
}

function NewClientDocuments({
    base,
    wasteRequest,
    requiredDocuments,
    onFinished,
}: {
    base: string;
    wasteRequest: WasteRequest;
    requiredDocuments: Parameter[];
    onFinished: () => void;
}) {
    const [uploaded, setUploaded] = useState<Record<string, WasteRequestDocument>>({});
    const [pendingKind, setPendingKind] = useState<string | null>(null);

    const upload = useMutation({
        mutationFn: async ({ documentKind, file }: { documentKind: string; file: File }) => {
            const formData = new FormData();
            formData.append('documentKind', documentKind);
            formData.append('file', file);
            return apiClient.postForm<WasteRequestDocument>(`${base}/${wasteRequest.id}/documents`, formData);
        },
        onMutate: ({ documentKind }) => setPendingKind(documentKind),
        onSuccess: (document, { documentKind }) => setUploaded((prev) => ({ ...prev, [documentKind]: document })),
        onError: (error) => toast.error((error as ApiError).message ?? 'No se pudo cargar el documento.'),
        onSettled: () => setPendingKind(null),
    });

    return (
        <Card>
            <CardHeader>
                <CardTitle>Documentos requeridos — {wasteRequest.folio}</CardTitle>
                <CardDescription>
                    No encontramos tu NIT registrado como cliente. Carga estos documentos para que podamos
                    continuar (PDF, JPG o PNG, máx. 10 MB).
                </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
                {requiredDocuments.map((doc) => {
                    const isUploaded = !!uploaded[doc.code];
                    const isPending = pendingKind === doc.code && upload.isPending;
                    return (
                        <div
                            key={doc.id}
                            className="flex items-center justify-between gap-3 rounded-lg border border-border p-3"
                        >
                            <div className="flex items-center gap-2">
                                {isUploaded ? (
                                    <CheckCircle2 className="size-4 text-primary" />
                                ) : (
                                    <FileUp className="size-4 text-muted-foreground" />
                                )}
                                <span className="text-sm">{doc.name}</span>
                            </div>
                            <label className="cursor-pointer">
                                <span className="text-sm font-medium text-primary underline-offset-2 hover:underline">
                                    {isPending ? 'Cargando…' : isUploaded ? 'Reemplazar' : 'Cargar archivo'}
                                </span>
                                <input
                                    type="file"
                                    accept=".pdf,.jpg,.jpeg,.png"
                                    className="hidden"
                                    disabled={isPending}
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        e.target.value = '';
                                        if (file) upload.mutate({ documentKind: doc.code, file });
                                    }}
                                />
                            </label>
                        </div>
                    );
                })}
                <Button className="mt-2" onClick={onFinished}>
                    Finalizar
                </Button>
            </CardContent>
        </Card>
    );
}

function Confirmation({ folio }: { folio: string }) {
    return (
        <motion.div variants={fadeUp} initial="hidden" animate="visible">
            <Card>
                <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
                    <CheckCircle2 className="size-12 text-primary" />
                    <h2 className="text-lg font-semibold text-foreground">Solicitud registrada</h2>
                    <p className="text-sm text-muted-foreground">
                        Tu folio es <span className="font-mono font-medium text-foreground">{folio}</span>. Nuestro
                        equipo comercial se pondrá en contacto para continuar el proceso.
                    </p>
                </CardContent>
            </Card>
        </motion.div>
    );
}
