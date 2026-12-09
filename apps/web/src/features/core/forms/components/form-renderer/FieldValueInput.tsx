import type { FormField, SelectOption } from '@repo/shared';
import { LONG_TEXT_MAX_LENGTH, SHORT_TEXT_MAX_LENGTH } from '@repo/shared';
import { Input } from '../../../../../components/ui/input';
import { Textarea } from '../../../../../components/ui/textarea';
import { Label } from '../../../../../components/ui/label';
import { Checkbox } from '../../../../../components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '../../../../../components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../../components/ui/select';
import { DatePicker } from '../../../../../components/ui/date-picker';

function optionsOf(config: Record<string, unknown>): SelectOption[] {
    return Array.isArray(config.options) ? (config.options as SelectOption[]) : [];
}

export function FieldValueInput({
    field,
    value,
    onChange,
}: {
    field: FormField;
    value: unknown;
    onChange: (value: unknown) => void;
}) {
    const id = `field-${field.key}`;
    const configuredMax = field.config.maxLength as number | undefined;

    switch (field.type) {
        case 'SHORT_TEXT':
            return (
                <Input
                    id={id}
                    value={(value as string) ?? ''}
                    maxLength={configuredMax ?? SHORT_TEXT_MAX_LENGTH}
                    onChange={(e) => onChange(e.target.value)}
                />
            );
        case 'LONG_TEXT': {
            const max = configuredMax ?? LONG_TEXT_MAX_LENGTH;
            const length = ((value as string) ?? '').length;
            return (
                <div className="grid gap-1">
                    <Textarea
                        id={id}
                        value={(value as string) ?? ''}
                        maxLength={max}
                        onChange={(e) => onChange(e.target.value)}
                    />
                    <span className="text-right text-xs text-muted-foreground">
                        {length}/{max}
                    </span>
                </div>
            );
        }
        case 'EMAIL':
            return (
                <Input
                    id={id}
                    type="email"
                    value={(value as string) ?? ''}
                    onChange={(e) => onChange(e.target.value)}
                />
            );
        case 'NUMBER':
            return (
                <Input
                    id={id}
                    type="number"
                    min={field.config.min as number | undefined}
                    max={field.config.max as number | undefined}
                    step={(field.config.step as number | undefined) ?? 'any'}
                    value={value === undefined || value === null ? '' : String(value)}
                    onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
                />
            );
        case 'DATE':
            return (
                <DatePicker
                    id={id}
                    value={(value as string) ?? null}
                    onChange={(next) => onChange(next ?? undefined)}
                />
            );
        case 'SELECT':
            return (
                <Select value={(value as string) ?? undefined} onValueChange={onChange}>
                    <SelectTrigger id={id} className="w-full">
                        <SelectValue placeholder="Selecciona una opción" />
                    </SelectTrigger>
                    <SelectContent>
                        {optionsOf(field.config).map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                                {option.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            );
        case 'RADIO':
            return (
                <RadioGroup value={(value as string) ?? undefined} onValueChange={onChange}>
                    {optionsOf(field.config).map((option) => (
                        <div key={option.value} className="flex items-center gap-2">
                            <RadioGroupItem value={option.value} id={`${id}-${option.value}`} />
                            <Label htmlFor={`${id}-${option.value}`} className="font-normal">
                                {option.label}
                            </Label>
                        </div>
                    ))}
                </RadioGroup>
            );
        case 'MULTI_SELECT': {
            const selected = new Set((value as string[]) ?? []);
            return (
                <div className="flex flex-col gap-2">
                    {optionsOf(field.config).map((option) => (
                        <div key={option.value} className="flex items-center gap-2">
                            <Checkbox
                                id={`${id}-${option.value}`}
                                checked={selected.has(option.value)}
                                onCheckedChange={(checked) => {
                                    const next = new Set(selected);
                                    if (checked === true) next.add(option.value);
                                    else next.delete(option.value);
                                    onChange([...next]);
                                }}
                            />
                            <Label htmlFor={`${id}-${option.value}`} className="font-normal">
                                {option.label}
                            </Label>
                        </div>
                    ))}
                </div>
            );
        }
        case 'FILE':
            return (
                <Input id={id} type="text" disabled placeholder="Carga de archivos disponible próximamente" />
            );
        case 'SECTION':
        case 'STATIC_TEXT':
            return null;
    }
}
