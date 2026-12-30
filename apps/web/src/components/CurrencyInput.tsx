import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Input } from './ui/input';
import { cn } from '@/lib/utils';

function groupThousands(intDigits: string): string {
    const trimmed = intDigits.replace(/^0+(?=\d)/, '');
    return trimmed.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function parseRaw(raw: string): { intPart: string; decPart: string; hasComma: boolean } {
    let intPart = '';
    let decPart = '';
    let hasComma = false;
    for (const char of raw) {
        if (char >= '0' && char <= '9') {
            if (hasComma) {
                if (decPart.length < 2) decPart += char;
            } else {
                intPart += char;
            }
        } else if (char === ',' && !hasComma) {
            hasComma = true;
        }
    }
    return { intPart, decPart, hasComma };
}

function formatDisplay(raw: string): string {
    const { intPart, decPart, hasComma } = parseRaw(raw);
    const grouped = groupThousands(intPart);
    if (!hasComma) return grouped;
    return `${grouped},${decPart}`;
}

function toNumeric(raw: string): number | null {
    const { intPart, decPart, hasComma } = parseRaw(raw);
    if (!intPart && !decPart) return null;
    const numericString = hasComma ? `${intPart || '0'}.${decPart || '0'}` : intPart || '0';
    return Number(numericString);
}

function numberToDisplay(value: number): string {
    if (Number.isInteger(value)) return groupThousands(String(value));
    const [intStr, decStr] = value.toFixed(2).split('.');
    return `${groupThousands(intStr)},${decStr}`;
}

export function CurrencyInput({
    value,
    onValueChange,
    className,
    ...props
}: {
    value: number | null;
    onValueChange: (value: number | null) => void;
} & Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange' | 'type'>) {
    const [text, setText] = useState(() => (value == null ? '' : numberToDisplay(value)));
    const lastEmitted = useRef(value);

    useEffect(() => {
        if (value !== lastEmitted.current) {
            setText(value == null ? '' : numberToDisplay(value));
            lastEmitted.current = value;
        }
    }, [value]);

    function handleChange(e: ChangeEvent<HTMLInputElement>) {
        const formatted = formatDisplay(e.target.value);
        const numeric = toNumeric(formatted);
        setText(formatted);
        lastEmitted.current = numeric;
        onValueChange(numeric);
    }

    return (
        <div className="relative">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                $
            </span>
            <Input
                type="text"
                inputMode="decimal"
                aria-label="Monto"
                value={text}
                onChange={handleChange}
                className={cn('pl-6', className)}
                {...props}
            />
        </div>
    );
}
