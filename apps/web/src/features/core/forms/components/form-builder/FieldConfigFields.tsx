import type { FormFieldType, SelectOption } from '@repo/shared';
import { LONG_TEXT_MAX_LENGTH, SAFE_TEXT_MESSAGE, SHORT_TEXT_MAX_LENGTH } from '@repo/shared';
import { Plus, Trash2 } from 'lucide-react';
import { Input } from '../../../../../components/ui/input';
import { Label } from '../../../../../components/ui/label';
import { Button } from '../../../../../components/ui/button';
import { Checkbox } from '../../../../../components/ui/checkbox';
import { FIELD_TYPE_META } from './field-type-meta';

function optionsOf(config: Record<string, unknown>): SelectOption[] {
    return Array.isArray(config.options) ? (config.options as SelectOption[]) : [];
}

export function FieldConfigFields({
    type,
    config,
    onChange,
}: {
    type: FormFieldType;
    config: Record<string, unknown>;
    onChange: (config: Record<string, unknown>) => void;
}) {
    if (FIELD_TYPE_META[type].hasOptions) {
        const options = optionsOf(config);
        return (
            <div className="grid gap-2">
                <Label>Opciones</Label>
                <div className="flex flex-col gap-2">
                    {options.map((option, index) => (
                        <div key={index} className="flex items-center gap-2">
                            <Input
                                value={option.label}
                                placeholder={`Opción ${index + 1}`}
                                onChange={(e) => {
                                    const next = [...options];
                                    next[index] = { value: e.target.value, label: e.target.value };
                                    onChange({ ...config, options: next });
                                }}
                            />
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                className="text-destructive hover:text-destructive"
                                onClick={() => onChange({ ...config, options: options.filter((_, i) => i !== index) })}
                            >
                                <Trash2 />
                                <span className="sr-only">Eliminar opción</span>
                            </Button>
                        </div>
                    ))}
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="self-start"
                        onClick={() =>
                            onChange({
                                ...config,
                                options: [...options, { value: `Opción ${options.length + 1}`, label: `Opción ${options.length + 1}` }],
                            })
                        }
                    >
                        <Plus />
                        Agregar opción
                    </Button>
                </div>
                <div className="flex items-center gap-2 pt-1">
                    <Checkbox
                        id="field-allow-other"
                        checked={config.allowOther === true}
                        onCheckedChange={(checked) => onChange({ ...config, allowOther: checked === true })}
                    />
                    <Label htmlFor="field-allow-other" className="font-normal">
                        Permitir opción "Otro"
                    </Label>
                </div>
            </div>
        );
    }

    if (type === 'NUMBER') {
        return (
            <div className="grid gap-2 sm:grid-cols-3">
                <div className="grid gap-2">
                    <Label htmlFor="field-min">Mínimo</Label>
                    <Input
                        id="field-min"
                        type="number"
                        value={(config.min as number | undefined) ?? ''}
                        onChange={(e) => onChange({ ...config, min: e.target.value === '' ? undefined : Number(e.target.value) })}
                    />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="field-max">Máximo</Label>
                    <Input
                        id="field-max"
                        type="number"
                        value={(config.max as number | undefined) ?? ''}
                        onChange={(e) => onChange({ ...config, max: e.target.value === '' ? undefined : Number(e.target.value) })}
                    />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="field-step">Paso</Label>
                    <Input
                        id="field-step"
                        type="number"
                        value={(config.step as number | undefined) ?? ''}
                        onChange={(e) => onChange({ ...config, step: e.target.value === '' ? undefined : Number(e.target.value) })}
                    />
                </div>
            </div>
        );
    }

    if (type === 'SHORT_TEXT' || type === 'LONG_TEXT') {
        const cap = type === 'SHORT_TEXT' ? SHORT_TEXT_MAX_LENGTH : LONG_TEXT_MAX_LENGTH;
        return (
            <div className="grid gap-2">
                <Label htmlFor="field-max-length">Longitud máxima</Label>
                <Input
                    id="field-max-length"
                    type="number"
                    min={1}
                    max={cap}
                    placeholder={String(cap)}
                    value={(config.maxLength as number | undefined) ?? ''}
                    onChange={(e) =>
                        onChange({ ...config, maxLength: e.target.value === '' ? undefined : Number(e.target.value) })
                    }
                />
                <p className="text-xs text-muted-foreground">
                    Sin valor se aplica el máximo de {cap} caracteres. {SAFE_TEXT_MESSAGE}.
                </p>
            </div>
        );
    }

    if (type === 'SECTION') {
        return (
            <div className="grid gap-2">
                <Label htmlFor="field-section-description">Descripción</Label>
                <Input
                    id="field-section-description"
                    value={(config.description as string | undefined) ?? ''}
                    onChange={(e) => onChange({ ...config, description: e.target.value })}
                />
            </div>
        );
    }

    if (type === 'STATIC_TEXT') {
        return (
            <div className="grid gap-2">
                <Label htmlFor="field-static-content">Contenido</Label>
                <Input
                    id="field-static-content"
                    required
                    value={(config.content as string | undefined) ?? ''}
                    onChange={(e) => onChange({ ...config, content: e.target.value })}
                />
            </div>
        );
    }

    return null;
}
