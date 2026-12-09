import { useState, type FormEvent } from 'react';
import type { CreateFormField, FormField, FormFieldType } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { DialogHeader, DialogTitle, DialogDescription } from '../../../../../components/ui/dialog';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Button } from '../../../../../components/ui/button';
import { Input } from '../../../../../components/ui/input';
import { Label } from '../../../../../components/ui/label';
import { Checkbox } from '../../../../../components/ui/checkbox';
import { Alert, AlertDescription } from '../../../../../components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../../components/ui/select';
import { FIELD_TYPE_META } from './field-type-meta';
import { FieldConfigFields } from './FieldConfigFields';
import { slugifyKey, uniqueKey } from './field-key';

function defaultConfigFor(type: FormFieldType): Record<string, unknown> {
    if (FIELD_TYPE_META[type].hasOptions) {
        return { options: [{ value: 'Opción 1', label: 'Opción 1' }], allowOther: false };
    }
    if (type === 'STATIC_TEXT') return { content: '' };
    return {};
}

function FieldEditorForm({
    field,
    existingKeys,
    saving,
    error,
    onSave,
    onCancel,
}: {
    field?: FormField;
    existingKeys: Set<string>;
    saving: boolean;
    error?: string;
    onSave: (dto: CreateFormField) => void;
    onCancel: () => void;
}) {
    const [type, setType] = useState<FormFieldType>(field?.type ?? 'SHORT_TEXT');
    const [label, setLabel] = useState(field?.label ?? '');
    const [helpText, setHelpText] = useState(field?.helpText ?? '');
    const [required, setRequired] = useState(field?.required ?? false);
    const [config, setConfig] = useState<Record<string, unknown>>(
        field?.config ?? defaultConfigFor(field?.type ?? 'SHORT_TEXT'),
    );

    function handleTypeChange(nextType: FormFieldType) {
        setType(nextType);
        setConfig(defaultConfigFor(nextType));
    }

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        const key = uniqueKey(slugifyKey(label), existingKeys, field?.key);
        onSave({ key, type, label, helpText: helpText || null, required, config });
    }

    const answerable = FIELD_TYPE_META[type].answerable;

    return (
        <>
            <DialogHeader>
                <DialogTitle>{field ? 'Editar campo' : 'Agregar campo'}</DialogTitle>
                <DialogDescription>
                    {field ? 'Modifica este campo del formulario.' : 'Configura el nuevo campo del formulario.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>{error}</AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="field-type">Tipo</Label>
                    <Select value={type} onValueChange={(value) => handleTypeChange(value as FormFieldType)}>
                        <SelectTrigger id="field-type" className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {Object.entries(FIELD_TYPE_META).map(([value, meta]) => (
                                <SelectItem key={value} value={value}>
                                    {meta.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="field-label">{type === 'STATIC_TEXT' ? 'Título' : 'Etiqueta'}</Label>
                    <Input id="field-label" required value={label} onChange={(e) => setLabel(e.target.value)} />
                </div>
                {answerable && (
                    <div className="grid gap-2">
                        <Label htmlFor="field-help-text">Texto de ayuda</Label>
                        <Input id="field-help-text" value={helpText} onChange={(e) => setHelpText(e.target.value)} />
                    </div>
                )}
                <FieldConfigFields type={type} config={config} onChange={setConfig} />
                {answerable && (
                    <div className="flex items-center gap-2">
                        <Checkbox
                            id="field-required"
                            checked={required}
                            onCheckedChange={(checked) => setRequired(checked === true)}
                        />
                        <Label htmlFor="field-required" className="font-normal">
                            Campo obligatorio
                        </Label>
                    </div>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onCancel}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={saving}>
                        {saving ? 'Guardando…' : 'Guardar'}
                    </Button>
                </div>
            </form>
        </>
    );
}

export function FieldEditorDialog({
    open,
    onOpenChange,
    field,
    existingKeys,
    saving,
    error,
    onSave,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    field?: FormField;
    existingKeys: Set<string>;
    saving: boolean;
    error?: string;
    onSave: (dto: CreateFormField) => void;
}) {
    return (
        <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
            <ResponsiveDialogContent size="form">
                {open && (
                    <FieldEditorForm
                        key={field?.id ?? 'new'}
                        field={field}
                        existingKeys={existingKeys}
                        saving={saving}
                        error={error}
                        onSave={onSave}
                        onCancel={() => onOpenChange(false)}
                    />
                )}
            </ResponsiveDialogContent>
        </ResponsiveDialog>
    );
}
