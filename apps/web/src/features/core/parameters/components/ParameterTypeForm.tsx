import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { AttributeValueType, CreateParameterTypeAttribute, ParameterType } from '@repo/shared';
import { Plus, X, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { codeFromName } from '../../../../lib/code-from-name';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Separator } from '../../../../components/ui/separator';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

export const parameterTypesQueryKey = ['parameter-types'] as const;

const ATTRIBUTE_TYPES: AttributeValueType[] = ['STRING', 'NUMBER', 'BOOLEAN', 'DATE', 'SELECT', 'FILE'];

type AttributeRow = {
    name: string;
    label: string;
    type: AttributeValueType;
    required: boolean;
    displayOrder: number;
    optionsText: string;
};

function emptyRow(displayOrder: number): AttributeRow {
    return { name: '', label: '', type: 'STRING', required: false, displayOrder, optionsText: '' };
}

type TypeFormValues = {
    code: string;
    name: string;
    description: string;
    attributes: AttributeRow[];
};

function emptyForm(): TypeFormValues {
    return { code: '', name: '', description: '', attributes: [] };
}

function parseOptions(text: string) {
    const options = text
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => {
            const [value, ...rest] = part.split(':');
            return { value: value.trim(), label: rest.join(':').trim() || value.trim() };
        });
    return options.length > 0 ? options : undefined;
}

export function ParameterTypeForm({
    parameterType,
    onDone,
}: {
    parameterType?: ParameterType;
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<TypeFormValues>(
        parameterType
            ? {
                  code: parameterType.code,
                  name: parameterType.name,
                  description: parameterType.description ?? '',
                  attributes: parameterType.attributeDefinitions.map((attr) => ({
                      name: attr.name,
                      label: attr.label,
                      type: attr.type,
                      required: attr.required,
                      displayOrder: attr.displayOrder,
                      optionsText: attr.options?.map((o) => `${o.value}:${o.label}`).join(', ') ?? '',
                  })),
              }
            : emptyForm(),
    );
    const [formError, setFormError] = useState<string | null>(null);

    function addAttribute() {
        setForm({ ...form, attributes: [...form.attributes, emptyRow(form.attributes.length)] });
    }

    function updateAttribute(index: number, patch: Partial<AttributeRow>) {
        const attributes = form.attributes.map((row, i) => (i === index ? { ...row, ...patch } : row));
        setForm({ ...form, attributes });
    }

    function removeAttribute(index: number) {
        setForm({ ...form, attributes: form.attributes.filter((_, i) => i !== index) });
    }

    const save = useMutation({
        mutationFn: async () => {
            const attributeDefinitions: CreateParameterTypeAttribute[] = form.attributes.map((row) => ({
                name: row.name,
                label: row.label,
                type: row.type,
                required: row.required,
                displayOrder: row.displayOrder,
                options: row.type === 'SELECT' ? parseOptions(row.optionsText) : undefined,
            }));

            const payload = {
                code: form.code,
                name: form.name,
                description: form.description,
                attributeDefinitions,
            };

            if (parameterType) {
                return apiClient.patch<ParameterType>(`/api/parameter-types/${parameterType.id}`, payload);
            }
            return apiClient.post<ParameterType>('/api/parameter-types', payload);
        },
        onSuccess: async () => {
            setFormError(null);
            toast.success(parameterType ? 'Tipo de parámetro actualizado.' : 'Tipo de parámetro creado.');
            await queryClient.invalidateQueries({ queryKey: parameterTypesQueryKey });
            onDone();
        },
        onError: (error) => {
            setFormError(error instanceof ApiError ? error.message : 'No se pudo guardar el tipo de parámetro.');
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>{parameterType ? 'Editar tipo de parámetro' : 'Crear tipo de parámetro'}</DialogTitle>
                <DialogDescription>
                    {parameterType
                        ? 'Modifica el tipo y sus atributos.'
                        : 'Define el tipo y sus atributos. Los parámetros creados con este tipo heredan la estructura.'}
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
                            <Label htmlFor="type-code">Código</Label>
                            <Input
                                id="type-code"
                                required
                                value={form.code}
                                onChange={(e) => setForm({ ...form, code: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="type-name">Nombre</Label>
                            <Input
                                id="type-name"
                                required
                                value={form.name}
                                onChange={(e) => {
                                    const name = e.target.value;
                                    setForm((prev) => ({ ...prev, name, code: codeFromName(name) }));
                                }}
                            />
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="type-description">Descripción</Label>
                            <Input
                                id="type-description"
                                value={form.description}
                                onChange={(e) => setForm({ ...form, description: e.target.value })}
                            />
                        </div>
                    </div>

                    <Separator />

                    <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-medium text-foreground">Atributos</h3>
                            <Button type="button" variant="outline" size="sm" onClick={addAttribute}>
                                <Plus />
                                Agregar atributo
                            </Button>
                        </div>

                        {form.attributes.length === 0 && (
                            <p className="text-sm text-muted-foreground">Sin atributos definidos.</p>
                        )}

                        {form.attributes.map((row, index) => (
                            <div
                                key={index}
                                className="grid grid-cols-1 gap-3 rounded-lg border border-border p-3 sm:grid-cols-[1fr_1fr_9rem_5rem_auto_auto] sm:items-end"
                            >
                                <div className="grid gap-1.5">
                                    <Label className="text-xs" htmlFor={`attr-name-${index}`}>
                                        Nombre
                                    </Label>
                                    <Input
                                        id={`attr-name-${index}`}
                                        required
                                        value={row.name}
                                        onChange={(e) => updateAttribute(index, { name: e.target.value })}
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label className="text-xs" htmlFor={`attr-label-${index}`}>
                                        Etiqueta
                                    </Label>
                                    <Input
                                        id={`attr-label-${index}`}
                                        required
                                        value={row.label}
                                        onChange={(e) => updateAttribute(index, { label: e.target.value })}
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label className="text-xs" htmlFor={`attr-type-${index}`}>
                                        Tipo
                                    </Label>
                                    <Select
                                        value={row.type}
                                        onValueChange={(value) =>
                                            updateAttribute(index, { type: value as AttributeValueType })
                                        }
                                    >
                                        <SelectTrigger id={`attr-type-${index}`} className="w-full">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {ATTRIBUTE_TYPES.map((type) => (
                                                <SelectItem key={type} value={type}>
                                                    {type}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-1.5">
                                    <Label className="text-xs" htmlFor={`attr-order-${index}`}>
                                        Orden
                                    </Label>
                                    <Input
                                        id={`attr-order-${index}`}
                                        type="number"
                                        value={row.displayOrder}
                                        onChange={(e) =>
                                            updateAttribute(index, { displayOrder: Number(e.target.value) })
                                        }
                                    />
                                </div>
                                <div className="flex items-center gap-2 pb-1.5">
                                    <Checkbox
                                        id={`attr-required-${index}`}
                                        checked={row.required}
                                        onCheckedChange={(checked) =>
                                            updateAttribute(index, { required: checked === true })
                                        }
                                    />
                                    <Label htmlFor={`attr-required-${index}`} className="text-xs font-normal">
                                        Requerido
                                    </Label>
                                </div>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    className="text-destructive hover:text-destructive"
                                    onClick={() => removeAttribute(index)}
                                >
                                    <X />
                                    <span className="sr-only">Quitar atributo</span>
                                </Button>
                                {row.type === 'SELECT' && (
                                    <div className="grid gap-1.5 sm:col-span-full">
                                        <Label className="text-xs" htmlFor={`attr-options-${index}`}>
                                            Opciones (formato: valor:etiqueta, valor:etiqueta)
                                        </Label>
                                        <Input
                                            id={`attr-options-${index}`}
                                            value={row.optionsText}
                                            onChange={(e) => updateAttribute(index, { optionsText: e.target.value })}
                                            placeholder="rojo:Rojo, azul:Azul"
                                        />
                                    </div>
                                )}
                            </div>
                        ))}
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
