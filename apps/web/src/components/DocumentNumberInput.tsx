import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent } from 'react';
import { formatNit, NIT_DOCUMENT_TYPE_CODE } from '@repo/shared';
import { Input } from './ui/input';

const DIGITS_ONLY_CODES = ['CC', 'CE', 'TI'];

function maskValue(raw: string, documentTypeCode: string | null | undefined): string {
    if (documentTypeCode === NIT_DOCUMENT_TYPE_CODE) {
        const digits = raw.replace(/\D/g, '').slice(0, 10);
        return digits.length < 4 ? digits : formatNit(digits);
    }
    if (documentTypeCode && DIGITS_ONLY_CODES.includes(documentTypeCode)) {
        return raw.replace(/\D/g, '');
    }
    // Passports are alphanumeric, and org-defined types have no known shape —
    // validation stays permissive for them, so the mask does too.
    return raw;
}

function countDigits(value: string, upTo: number): number {
    return value.slice(0, upTo).replace(/\D/g, '').length;
}

function caretAfterDigits(value: string, digits: number): number {
    if (digits <= 0) return 0;
    let seen = 0;
    for (let i = 0; i < value.length; i += 1) {
        if (/\d/.test(value[i] as string)) {
            seen += 1;
            if (seen === digits) return i + 1;
        }
    }
    return value.length;
}

export function DocumentNumberInput({
    value,
    onValueChange,
    documentTypeCode,
    ...props
}: {
    value: string;
    onValueChange: (value: string) => void;
    documentTypeCode: string | null | undefined;
} & Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange' | 'type'>) {
    const inputRef = useRef<HTMLInputElement>(null);
    const caretDigits = useRef<number | null>(null);
    const [text, setText] = useState(() => maskValue(value, documentTypeCode));

    useEffect(() => {
        const masked = maskValue(value, documentTypeCode);
        setText((current) => (current === masked ? current : masked));
        if (masked !== value) onValueChange(masked);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [documentTypeCode]);

    useEffect(() => {
        if (value !== text) setText(maskValue(value, documentTypeCode));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value]);

    useLayoutEffect(() => {
        if (caretDigits.current === null) return;
        const position = caretAfterDigits(text, caretDigits.current);
        caretDigits.current = null;
        inputRef.current?.setSelectionRange(position, position);
    }, [text]);

    function handleChange(e: ChangeEvent<HTMLInputElement>) {
        const raw = e.target.value;
        const masked = maskValue(raw, documentTypeCode);
        caretDigits.current = countDigits(raw, e.target.selectionStart ?? raw.length);
        setText(masked);
        onValueChange(masked);
    }

    return (
        <Input
            ref={inputRef}
            type="text"
            inputMode={documentTypeCode === 'PP' ? 'text' : 'numeric'}
            value={text}
            onChange={handleChange}
            {...props}
        />
    );
}
