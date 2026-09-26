import { Fragment, useState, type ChangeEvent, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { WASTE_REQUEST_CATALOG_CODES, type CreateParameter, type Parameter, type ParameterType } from '@repo/shared';
import { AlertCircle, Eye, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import { sortedAttributes, formatDownloadUrl, resolveFileType } from '../../lib/parameter-attributes';
import { wasteRequestCatalogsQueryKey } from '../../lib/waste-request-catalogs';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Checkbox } from '../ui/checkbox';
import { Alert, AlertDescription } from '../ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { DocumentViewerDialog } from '../DocumentViewerDialogLazy';
import { useOnlineStatus } from '../../hooks/use-online-status';

const ALLOWED_FORMAT_EXTENSIONS = '.pdf,.doc,.docx,.xls,.xlsx';
const NO_DEFAULT_UNIT = '__none__';

type ParameterFormValues = Omit<CreateParameter, 'attributes'> & { attributes: Record<string, unknown> };

function emptyForm(parameterTypeId = ''): ParameterFormValues {
    return { parameterTypeId, code: '', name: '', description: '', active: true, attributes: {} };
}

function buildAttributesPayload(type: ParameterType, values: Record<string, unknown>) {
    const payload: Record<string, unknown> = {};
    for (const attr of type.attributeDefinitions) {
        const raw = values[attr.name];

        if (attr.type === 'BOOLEAN') {
            payload[attr.name] = Boolean(raw);
            continue;
        }

        if (attr.type === 'FILE') {
            const storagePath = typeof raw === 'string' ? raw : '';
            if (!storagePath) {
                if (attr.required) {
                    throw new Error(`El campo "${attr.label}" es obligatorio.`);
                }
                continue;
            }
            payload[attr.name] = storagePath;
            continue;
        }

        const strValue = typeof raw === 'string' ? raw : raw == null ? '' : String(raw);
        if (strValue.trim() === '') {
            if (attr.required) {
                throw new Error(`El campo "${attr.label}" es obligatorio.`);
            }
            continue;
        }

        payload[attr.name] = attr.type === 'NUMBER' ? Number(strValue) : strValue;
    }
    return payload;
}

export function ParameterForm({
    parameter,
    parameterTypes,
    defaultParameterTypeId,
    onDone,
}: {
    parameter?: Parameter;
    parameterTypes: ParameterType[] | undefined;
    defaultParameterTypeId?: string;
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<ParameterFormValues>(
        parameter
            ? {
                  parameterTypeId: parameter.parameterTypeId,
                  code: parameter.code,
                  name: parameter.name,
                  description: parameter.description ?? '',
                  active: parameter.active,
                  attributes: parameter.attributes,
              }
            : emptyForm(defaultParameterTypeId),
    );
    const [formError, setFormError] = useState<string | null>(null);
    const [uploadingAttribute, setUploadingAttribute] = useState<string | null>(null);
    const [viewingStoragePath, setViewingStoragePath] = useState<string | null>(null);

    const selectedType = parameterTypes?.find((type) => type.id === form.parameterTypeId);
    const isWasteType = selectedType?.code === WASTE_REQUEST_CATALOG_CODES.wasteType;
    const isVehicleType = selectedType?.code === WASTE_REQUEST_CATALOG_CODES.vehicleType;
    const measurementUnitTypeId = parameterTypes?.find(
        (type) => type.code === WASTE_REQUEST_CATALOG_CODES.measurementUnit,
    )?.id;

    const { data: measurementUnits } = useQuery({
        queryKey: ['parameters', measurementUnitTypeId],
        queryFn: () => apiClient.get<Parameter[]>(`/api/parameters?parameterTypeId=${measurementUnitTypeId}`),
        enabled: (isWasteType || isVehicleType) && !!measurementUnitTypeId,
    });

    function setAttribute(name: string, value: unknown) {
        setForm((prev) => ({ ...prev, attributes: { ...prev.attributes, [name]: value } }));
    }

    const uploadFile = useMutation({
        mutationFn: async ({ name, file }: { name: string; file: File }) => {
            const formData = new FormData();
            formData.append('file', file);
            const result = await apiClient.postForm<{ storagePath: string }>(
                '/api/parameters/attribute-files',
                formData,
            );
            return { name, storagePath: result.storagePath };
        },
        onSuccess: ({ name, storagePath }) => {
            setAttribute(name, storagePath);
        },
        onError: (error) => {
            toast.error(error instanceof ApiError ? error.message : 'No se pudo subir el archivo.');
        },
        onSettled: () => setUploadingAttribute(null),
    });

    function handleFileChange(attrName: string, e: ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setUploadingAttribute(attrName);
        uploadFile.mutate({ name: attrName, file });
    }

    const save = useMutation({
        mutationFn: async () => {
            if (!selectedType) {
                throw new Error('Elegí un tipo de parámetro.');
            }
            const attributes = buildAttributesPayload(selectedType, form.attributes);

            if (selectedType.code === WASTE_REQUEST_CATALOG_CODES.wasteType) {
                const defaultUnit = form.attributes.defaultMeasurementUnitId;
                if (typeof defaultUnit === 'string' && defaultUnit) {
                    attributes.defaultMeasurementUnitId = defaultUnit;
                    attributes.lockMeasurementUnit = Boolean(form.attributes.lockMeasurementUnit);
                }
            }

            if (selectedType.code === WASTE_REQUEST_CATALOG_CODES.vehicleType) {
                const capacityUnit = form.attributes.capacidadMaximaUnidadId;
                if (typeof capacityUnit === 'string' && capacityUnit) {
                    attributes.capacidadMaximaUnidadId = capacityUnit;
                }
            }

            const payload = {
                parameterTypeId: form.parameterTypeId,
                code: form.code,
                name: form.name,
                description: form.description,
                active: form.active,
                attributes,
            };

            if (parameter) {
                return apiClient.patch<Parameter>(`/api/parameters/${parameter.id}`, payload);
            }
            return apiClient.post<Parameter>('/api/parameters', payload);
        },
        onSuccess: async () => {
            setFormError(null);
            toast.success(parameter ? 'Parámetro actualizado.' : 'Parámetro creado.');
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['parameters'] }),
                queryClient.invalidateQueries({ queryKey: wasteRequestCatalogsQueryKey }),
            ]);
            onDone();
        },
        onError: (error) => {
            setFormError(error instanceof Error ? error.message : 'No se pudo guardar el parámetro.');
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>{parameter ? 'Editar parámetro' : 'Crear parámetro'}</DialogTitle>
                <DialogDescription>
                    {parameter ? 'Modifica los datos del parámetro.' : 'Completa los datos para crear un parámetro.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-4">
                    {formError && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>{formError}</AlertDescription>
                        </Alert>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="param-type">Tipo</Label>
                            <Select
                                value={form.parameterTypeId}
                                onValueChange={(value) => setForm({ ...form, parameterTypeId: value, attributes: {} })}
                            >
                                <SelectTrigger id="param-type" className="w-full">
                                    <SelectValue placeholder="Elegí un tipo" />
                                </SelectTrigger>
                                <SelectContent>
                                    {parameterTypes?.map((type) => (
                                        <SelectItem key={type.id} value={type.id}>
                                            {type.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="param-code">Código</Label>
                            <Input
                                id="param-code"
                                required
                                value={form.code}
                                onChange={(e) => setForm({ ...form, code: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="param-name">Nombre</Label>
                            <Input
                                id="param-name"
                                required
                                value={form.name}
                                onChange={(e) => setForm({ ...form, name: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="param-description">Descripción</Label>
                            <Input
                                id="param-description"
                                value={form.description ?? ''}
                                onChange={(e) => setForm({ ...form, description: e.target.value })}
                            />
                        </div>
                    </div>

                    {isWasteType && (
                        <div className="grid gap-3 border-t border-border pt-4 sm:max-w-xs">
                            <div className="grid gap-2">
                                <Label htmlFor="param-default-unit">Unidad de medida por defecto (opcional)</Label>
                                <Select
                                    value={
                                        typeof form.attributes.defaultMeasurementUnitId === 'string'
                                            ? form.attributes.defaultMeasurementUnitId
                                            : NO_DEFAULT_UNIT
                                    }
                                    onValueChange={(v) => {
                                        setAttribute('defaultMeasurementUnitId', v === NO_DEFAULT_UNIT ? undefined : v);
                                        if (v === NO_DEFAULT_UNIT) {
                                            setAttribute('lockMeasurementUnit', false);
                                        }
                                    }}
                                >
                                    <SelectTrigger id="param-default-unit" className="w-full">
                                        <SelectValue placeholder="Sin unidad por defecto" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value={NO_DEFAULT_UNIT}>Sin unidad por defecto</SelectItem>
                                        {measurementUnits?.map((unit) => (
                                            <SelectItem key={unit.id} value={unit.id}>
                                                {unit.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="flex items-center gap-2">
                                <Checkbox
                                    id="param-lock-unit"
                                    checked={Boolean(form.attributes.lockMeasurementUnit)}
                                    disabled={typeof form.attributes.defaultMeasurementUnitId !== 'string'}
                                    onCheckedChange={(checked) => setAttribute('lockMeasurementUnit', checked === true)}
                                />
                                <Label htmlFor="param-lock-unit" className="font-normal">
                                    No permitir cambiar la unidad (queda fija a la unidad por defecto)
                                </Label>
                            </div>
                        </div>
                    )}

                    {selectedType && sortedAttributes(selectedType).length > 0 && (
                        <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
                            {sortedAttributes(selectedType).map((attr) => {
                                const value = form.attributes[attr.name];
                                const fieldId = `attr-${attr.name}`;

                                if (attr.type === 'BOOLEAN') {
                                    return (
                                        <div key={attr.id} className="flex items-center gap-2">
                                            <Checkbox
                                                id={fieldId}
                                                checked={Boolean(value)}
                                                onCheckedChange={(checked) =>
                                                    setAttribute(attr.name, checked === true)
                                                }
                                            />
                                            <Label htmlFor={fieldId} className="font-normal">
                                                {attr.label}
                                            </Label>
                                        </div>
                                    );
                                }

                                if (attr.type === 'FILE') {
                                    const storagePath = typeof value === 'string' ? value : '';
                                    const isUploading = uploadingAttribute === attr.name;
                                    return (
                                        <div key={attr.id} className="grid gap-2">
                                            <Label htmlFor={fieldId}>
                                                {attr.label}
                                                {attr.required && ' *'}
                                            </Label>
                                            <div className="flex items-center gap-2">
                                                {storagePath && parameter && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setViewingStoragePath(storagePath)}
                                                        className="flex items-center gap-1.5 text-sm text-primary underline-offset-2 hover:underline"
                                                    >
                                                        <Eye className="size-3.5 shrink-0" />
                                                        Ver archivo
                                                    </button>
                                                )}
                                                {storagePath && !parameter && (
                                                    <span className="text-sm text-muted-foreground">
                                                        Archivo listo para guardar.
                                                    </span>
                                                )}
                                                <Label
                                                    htmlFor={fieldId}
                                                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-input px-2.5 text-sm font-medium hover:bg-accent"
                                                >
                                                    <Upload className="size-3.5 shrink-0" />
                                                    {isUploading
                                                        ? 'Subiendo…'
                                                        : storagePath
                                                          ? 'Reemplazar'
                                                          : 'Subir archivo'}
                                                </Label>
                                                <input
                                                    id={fieldId}
                                                    type="file"
                                                    accept={ALLOWED_FORMAT_EXTENSIONS}
                                                    className="hidden"
                                                    disabled={isUploading}
                                                    onChange={(e) => handleFileChange(attr.name, e)}
                                                />
                                            </div>
                                        </div>
                                    );
                                }

                                if (attr.type === 'SELECT') {
                                    return (
                                        <div key={attr.id} className="grid gap-2">
                                            <Label htmlFor={fieldId}>
                                                {attr.label}
                                                {attr.required && ' *'}
                                            </Label>
                                            <Select
                                                value={typeof value === 'string' ? value : ''}
                                                onValueChange={(v) => setAttribute(attr.name, v)}
                                            >
                                                <SelectTrigger id={fieldId} className="w-full">
                                                    <SelectValue placeholder="Elegí una opción" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {attr.options?.map((option) => (
                                                        <SelectItem key={option.value} value={option.value}>
                                                            {option.label}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    );
                                }

                                const numberField = (
                                    <div key={attr.id} className="grid gap-2">
                                        <Label htmlFor={fieldId}>
                                            {attr.label}
                                            {attr.required && ' *'}
                                        </Label>
                                        <Input
                                            id={fieldId}
                                            type={
                                                attr.type === 'NUMBER'
                                                    ? 'number'
                                                    : attr.type === 'DATE'
                                                      ? 'date'
                                                      : 'text'
                                            }
                                            required={attr.required}
                                            value={typeof value === 'string' || typeof value === 'number' ? value : ''}
                                            onChange={(e) => setAttribute(attr.name, e.target.value)}
                                        />
                                    </div>
                                );

                                if (isVehicleType && attr.name === 'capacidad_maxima') {
                                    return (
                                        <Fragment key={attr.id}>
                                            {numberField}
                                            <div className="grid gap-2">
                                                <Label htmlFor="param-capacity-unit">
                                                    Unidad de medida (opcional)
                                                </Label>
                                                <Select
                                                    value={
                                                        typeof form.attributes.capacidadMaximaUnidadId === 'string'
                                                            ? form.attributes.capacidadMaximaUnidadId
                                                            : NO_DEFAULT_UNIT
                                                    }
                                                    onValueChange={(v) =>
                                                        setAttribute(
                                                            'capacidadMaximaUnidadId',
                                                            v === NO_DEFAULT_UNIT ? undefined : v,
                                                        )
                                                    }
                                                >
                                                    <SelectTrigger id="param-capacity-unit" className="w-full">
                                                        <SelectValue placeholder="Sin unidad" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value={NO_DEFAULT_UNIT}>Sin unidad</SelectItem>
                                                        {measurementUnits?.map((unit) => (
                                                            <SelectItem key={unit.id} value={unit.id}>
                                                                {unit.name}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        </Fragment>
                                    );
                                }

                                return numberField;
                            })}
                        </div>
                    )}

                    <div className="flex items-center gap-2">
                        <Checkbox
                            id="param-active"
                            checked={form.active ?? true}
                            onCheckedChange={(checked) => setForm({ ...form, active: checked === true })}
                        />
                        <Label htmlFor="param-active" className="font-normal">
                            Activo
                        </Label>
                    </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending || uploadFile.isPending || !isOnline}>
                        {save.isPending ? 'Guardando…' : 'Guardar'}
                    </Button>
                </div>
            </form>
            {parameter && (
                <DocumentViewerDialog
                    open={viewingStoragePath !== null}
                    onOpenChange={(open) => !open && setViewingStoragePath(null)}
                    documents={
                        viewingStoragePath
                            ? [
                                  {
                                      uri: formatDownloadUrl(parameter.id),
                                      fileType: resolveFileType({ url: viewingStoragePath }) ?? 'bin',
                                      fileName: parameter.name,
                                  },
                              ]
                            : []
                    }
                />
            )}
        </>
    );
}
