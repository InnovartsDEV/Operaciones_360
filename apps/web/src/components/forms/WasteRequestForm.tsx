import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateWasteRequest, WasteRequest, WasteRequestDocument } from '@repo/shared';
import { AlertCircle, CheckCircle2, FileUp } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import { WASTE_REQUEST_CATALOG_CODES, useParametersForType } from '../../lib/waste-request-catalogs';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { Checkbox } from '../ui/checkbox';
import { Alert, AlertDescription } from '../ui/alert';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

export const wasteRequestsQueryKey = ['waste-requests'] as const;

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

export function WasteRequestForm({ onDone }: { onDone: () => void }) {
    const queryClient = useQueryClient();
    const [form, setForm] = useState<CreateWasteRequest>(emptyForm);
    const [createdRequest, setCreatedRequest] = useState<WasteRequest | null>(null);

    const documentTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.documentType);
    const wasteTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.wasteType);
    const measurementUnits = useParametersForType(WASTE_REQUEST_CATALOG_CODES.measurementUnit);
    const vehicleTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType);
    const pickupFrequencies = useParametersForType(WASTE_REQUEST_CATALOG_CODES.pickupFrequency);

    const create = useMutation({
        mutationFn: () => apiClient.post<WasteRequest>('/api/waste-requests', form),
        onSuccess: async (result) => {
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
            if (result.clientId) {
                // Cliente existente (paso 7 del flujo principal) — nada más que hacer.
                toast.success(`Solicitud ${result.folio} creada.`);
                onDone();
                return;
            }
            // Cliente nuevo (A3) — se mantiene el diálogo abierto para cargar documentos.
            setCreatedRequest(result);
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        create.mutate();
    }

    if (createdRequest) {
        return <NewClientDocuments wasteRequest={createdRequest} onDone={onDone} />;
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>Nueva solicitud de recolección</DialogTitle>
                <DialogDescription>
                    Completa los datos del solicitante, el residuo y, si aplica, el transporte.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex max-h-[70vh] flex-col gap-6 overflow-y-auto pr-1">
                {create.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(create.error as ApiError).message ?? 'No se pudo crear la solicitud.'}
                        </AlertDescription>
                    </Alert>
                )}

                <section className="flex flex-col gap-3">
                    <h3 className="text-sm font-medium text-muted-foreground">Datos del solicitante</h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="wr-document-type">Tipo de documento</Label>
                            <Select
                                value={form.requesterDocumentTypeId || undefined}
                                onValueChange={(value) => setForm({ ...form, requesterDocumentTypeId: value })}
                            >
                                <SelectTrigger id="wr-document-type" className="w-full">
                                    <SelectValue placeholder="Selecciona" />
                                </SelectTrigger>
                                <SelectContent>
                                    {documentTypes.data?.map((p) => (
                                        <SelectItem key={p.id} value={p.id}>
                                            {p.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="wr-document-number">Número de documento</Label>
                            <Input
                                id="wr-document-number"
                                required
                                value={form.requesterDocumentNumber}
                                onChange={(e) => setForm({ ...form, requesterDocumentNumber: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="wr-name">Razón social / Nombre</Label>
                            <Input
                                id="wr-name"
                                required
                                value={form.requesterName}
                                onChange={(e) => setForm({ ...form, requesterName: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="wr-email">Correo electrónico</Label>
                            <Input
                                id="wr-email"
                                type="email"
                                required
                                value={form.requesterEmail}
                                onChange={(e) => setForm({ ...form, requesterEmail: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="wr-phone">Teléfono de contacto</Label>
                            <Input
                                id="wr-phone"
                                required
                                value={form.requesterPhone}
                                onChange={(e) => setForm({ ...form, requesterPhone: e.target.value })}
                            />
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <Checkbox
                            id="wr-public-utility"
                            checked={form.isPublicUtility}
                            onCheckedChange={(checked) =>
                                setForm({ ...form, isPublicUtility: checked === true, nuapCode: checked === true ? form.nuapCode : null })
                            }
                        />
                        <Label htmlFor="wr-public-utility" className="font-normal">
                            Es empresa prestadora de servicios públicos
                        </Label>
                    </div>
                    {form.isPublicUtility && (
                        <div className="grid gap-2">
                            <Label htmlFor="wr-nuap">Código NUAP</Label>
                            <Input
                                id="wr-nuap"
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
                            <Label htmlFor="wr-waste-type">Tipo de residuo</Label>
                            <Select
                                value={form.wasteTypeId || undefined}
                                onValueChange={(value) => setForm({ ...form, wasteTypeId: value })}
                            >
                                <SelectTrigger id="wr-waste-type" className="w-full">
                                    <SelectValue placeholder="Selecciona" />
                                </SelectTrigger>
                                <SelectContent>
                                    {wasteTypes.data?.map((p) => (
                                        <SelectItem key={p.id} value={p.id}>
                                            {p.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="wr-vehicle-type">Tipo de vehículo requerido</Label>
                            <Select
                                value={form.vehicleTypeId ?? '__none__'}
                                onValueChange={(value) =>
                                    setForm({ ...form, vehicleTypeId: value === '__none__' ? null : value })
                                }
                            >
                                <SelectTrigger id="wr-vehicle-type" className="w-full">
                                    <SelectValue placeholder="Selecciona" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="__none__">Sin especificar</SelectItem>
                                    {vehicleTypes.data?.map((p) => (
                                        <SelectItem key={p.id} value={p.id}>
                                            {p.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="wr-quantity">Cantidad aproximada</Label>
                            <Input
                                id="wr-quantity"
                                type="number"
                                step="0.01"
                                min={0}
                                required
                                value={form.approximateQuantity}
                                onChange={(e) => setForm({ ...form, approximateQuantity: Number(e.target.value) })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="wr-measurement-unit">Unidad de medida</Label>
                            <Select
                                value={form.measurementUnitId || undefined}
                                onValueChange={(value) => setForm({ ...form, measurementUnitId: value })}
                            >
                                <SelectTrigger id="wr-measurement-unit" className="w-full">
                                    <SelectValue placeholder="Selecciona" />
                                </SelectTrigger>
                                <SelectContent>
                                    {measurementUnits.data?.map((p) => (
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
                            id="wr-requires-transport"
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
                        <Label htmlFor="wr-requires-transport" className="font-normal">
                            Requiere que RCH transporte el residuo
                        </Label>
                    </div>
                    {form.requiresTransport && (
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="grid gap-2 sm:col-span-2">
                                <Label htmlFor="wr-pickup-address">Dirección de recolección</Label>
                                <Input
                                    id="wr-pickup-address"
                                    required
                                    value={form.pickupAddress ?? ''}
                                    onChange={(e) => setForm({ ...form, pickupAddress: e.target.value || null })}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="wr-pickup-frequency">Frecuencia de recolección</Label>
                                <Select
                                    value={form.pickupFrequencyId ?? undefined}
                                    onValueChange={(value) => setForm({ ...form, pickupFrequencyId: value })}
                                >
                                    <SelectTrigger id="wr-pickup-frequency" className="w-full">
                                        <SelectValue placeholder="Selecciona" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {pickupFrequencies.data?.map((p) => (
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
                            id="wr-credit-study"
                            checked={form.creditStudyAuthorized}
                            onCheckedChange={(checked) => setForm({ ...form, creditStudyAuthorized: checked === true })}
                        />
                        <Label htmlFor="wr-credit-study" className="font-normal">
                            Autorizo el estudio de crédito
                        </Label>
                    </div>
                    <div className="flex items-center gap-2">
                        <Checkbox
                            id="wr-data-processing"
                            required
                            checked={form.dataProcessingAccepted}
                            onCheckedChange={(checked) => setForm({ ...form, dataProcessingAccepted: checked === true })}
                        />
                        <Label htmlFor="wr-data-processing" className="font-normal">
                            Acepto el tratamiento de datos personales
                        </Label>
                    </div>
                </section>

                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={create.isPending || !form.dataProcessingAccepted}>
                        {create.isPending ? 'Enviando…' : 'Enviar solicitud'}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}

// A3 / E6: cliente nuevo — se piden los documentos obligatorios (RN-08)
// antes de dar el flujo por terminado.
function NewClientDocuments({ wasteRequest, onDone }: { wasteRequest: WasteRequest; onDone: () => void }) {
    const requiredDocuments = useParametersForType(WASTE_REQUEST_CATALOG_CODES.requiredDocument);
    const [uploaded, setUploaded] = useState<Record<string, WasteRequestDocument>>({});
    const [pendingKind, setPendingKind] = useState<string | null>(null);

    const upload = useMutation({
        mutationFn: async ({ documentKind, file }: { documentKind: string; file: File }) => {
            const formData = new FormData();
            formData.append('documentKind', documentKind);
            formData.append('file', file);
            return apiClient.postForm<WasteRequestDocument>(
                `/api/waste-requests/${wasteRequest.id}/documents`,
                formData,
            );
        },
        onMutate: ({ documentKind }) => setPendingKind(documentKind),
        onSuccess: (document, { documentKind }) => {
            setUploaded((prev) => ({ ...prev, [documentKind]: document }));
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cargar el documento.');
        },
        onSettled: () => setPendingKind(null),
    });

    const allUploaded =
        !!requiredDocuments.data?.length && requiredDocuments.data.every((doc) => uploaded[doc.code]);

    return (
        <>
            <DialogHeader>
                <DialogTitle>Documentos requeridos — {wasteRequest.folio}</DialogTitle>
                <DialogDescription>
                    Este NIT no está registrado como cliente. Carga los documentos obligatorios para
                    continuar (PDF, JPG o PNG, máx. 10 MB).
                </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-3">
                {requiredDocuments.data?.map((doc) => {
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
            </div>
            <DialogFooter>
                {!allUploaded && (
                    <p className="mr-auto self-center text-xs text-muted-foreground">
                        Puedes completar la carga más tarde desde el detalle de la solicitud.
                    </p>
                )}
                <Button
                    onClick={() => {
                        toast.success(`Solicitud ${wasteRequest.folio} creada.`);
                        onDone();
                    }}
                >
                    Finalizar
                </Button>
            </DialogFooter>
        </>
    );
}
