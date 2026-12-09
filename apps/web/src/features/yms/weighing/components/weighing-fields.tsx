import { useLayoutEffect, useMemo, useRef, type ChangeEvent, type ReactNode } from 'react';
import { formatWeightInput, parseWeightInput, type Scale } from '@repo/shared';
import { formatWeightKg } from '../../../../lib/weighing';
import { Radio } from 'lucide-react';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';

export function FieldError({ id, message }: { id: string; message: string | null }) {
    if (!message) return null;
    return (
        <p id={id} className="text-xs text-destructive">
            {message}
        </p>
    );
}

export function ScaleSelectField({
    id,
    label,
    scales,
    value,
    onChange,
    error,
    emptyMessage,
}: {
    id: string;
    label: string;
    scales: Scale[];
    value: string;
    onChange: (value: string) => void;
    error: string | null;
    emptyMessage: string;
}) {
    const sortedScales = useMemo(
        () => scales.filter((scale) => scale.active).sort((a, b) => a.name.localeCompare(b.name, 'es')),
        [scales],
    );

    const errorId = `${id}-error`;

    return (
        <div className="grid content-start gap-2">
            <div className="flex h-5 items-center">
                <Label htmlFor={id}>{label}</Label>
            </div>
            <Select value={value || undefined} onValueChange={onChange} disabled={sortedScales.length === 0}>
                <SelectTrigger
                    id={id}
                    className="w-full"
                    aria-invalid={!!error}
                    aria-describedby={error ? errorId : undefined}
                >
                    <SelectValue placeholder={sortedScales.length === 0 ? emptyMessage : 'Selecciona una báscula'} />
                </SelectTrigger>
                <SelectContent>
                    {sortedScales.map((scale) => (
                        <SelectItem key={scale.id} value={scale.id}>
                            {scale.name}{' '}
                            <span className="font-mono text-xs text-muted-foreground">{scale.code}</span>
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
            <FieldError id={errorId} message={error} />
        </div>
    );
}

export function WeightField({
    id,
    label,
    value,
    onChange,
    hint,
    error,
    onRead,
    reading = false,
    readDisabled = false,
    labelAdornment,
}: {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
    hint?: string | null;
    error: string | null;
    onRead?: () => void;
    reading?: boolean;
    readDisabled?: boolean;
    labelAdornment?: ReactNode;
}) {
    const inputRef = useRef<HTMLInputElement>(null);
    const pendingCaret = useRef<number | null>(null);
    const hintId = `${id}-hint`;
    const errorId = `${id}-error`;
    const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
    const parsedWeight = parseWeightInput(value);

    function handleChange(e: ChangeEvent<HTMLInputElement>) {
        const input = e.target;
        const caret = input.selectionStart;
        const caretAtEnd = caret !== null && caret === input.value.length && input.selectionEnd === caret;
        if (!caretAtEnd && caret !== null) {
            pendingCaret.current = Array.from(input.value.slice(0, caret)).filter((char) => /[\d,]/.test(char)).length;
        }
        onChange(formatWeightInput(input.value));
    }

    useLayoutEffect(() => {
        const input = inputRef.current;
        if (!input || pendingCaret.current === null) return;
        const target = pendingCaret.current;
        pendingCaret.current = null;
        let seen = 0;
        let position = 0;
        while (position < input.value.length && seen < target) {
            if (/[\d,]/.test(input.value[position] ?? '')) seen += 1;
            if (seen < target) position += 1;
        }
        if (seen === target) {
            const next = seen === 0 ? 0 : position + 1;
            input.setSelectionRange(next, next);
        }
    });

    return (
        <div className="grid content-start gap-2">
            <div className="flex h-5 items-center gap-1.5">
                <Label htmlFor={id}>{label}</Label>
                {labelAdornment}
            </div>
            <div className="flex gap-2">
            <div className="relative flex-1">
                <Input
                    ref={inputRef}
                    id={id}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0"
                    className="pr-10 text-right font-medium tabular-nums"
                    value={formatWeightInput(value)}
                    onChange={handleChange}
                    aria-invalid={!!error}
                    aria-describedby={describedBy}
                />
                <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground"
                >
                    kg
                </span>
            </div>
                {onRead && (
                    <Button type="button" variant="outline" onClick={onRead} disabled={readDisabled || reading}>
                        <Radio />
                        {reading ? 'Leyendo…' : 'Leer báscula'}
                    </Button>
                )}
            </div>
            {parsedWeight !== null && parsedWeight > 0 && (
                <p className="text-xs font-medium text-foreground" aria-live="polite">
                    Se registrará: {formatWeightKg(parsedWeight)}
                </p>
            )}
            {hint && (
                <p id={hintId} className="text-xs text-muted-foreground">
                    {hint}
                </p>
            )}
            <FieldError id={errorId} message={error} />
        </div>
    );
}
