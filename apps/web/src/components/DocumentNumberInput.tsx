import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent } from 'react';
import { formatNit, formatStoredNit, NIT_DOCUMENT_TYPE_CODE } from '@repo/shared';
import { Input } from './ui/input';

// Caps match the max length allowed by DOCUMENT_NUMBER_RULES in @repo/shared,
// so the field can't be typed past what documentNumberError would reject anyway.
const DIGITS_ONLY_MAX_LENGTH: Record<string, number> = { CC: 10, TI: 11 };
const PASSPORT_DOCUMENT_TYPE_CODE = 'PP';

function hydrateValue(raw: string, documentTypeCode: string | null | undefined): string {
    if (documentTypeCode === NIT_DOCUMENT_TYPE_CODE && raw.trim()) {
        return maskValue(formatStoredNit(raw), documentTypeCode);
    }
    return maskValue(raw, documentTypeCode);
}

function maskValue(raw: string, documentTypeCode: string | null | undefined): string {
    if (documentTypeCode === NIT_DOCUMENT_TYPE_CODE) {
        const digits = raw.replace(/\D/g, '').slice(0, 11);
        // Only 10 digits give an explicit check digit (the one the user typed).
        // Formatting earlier would make formatNit invent one from 8-9 bare digits,
        // which then changes on every keystroke and looks like phantom digits.
        if (digits.length < 10) return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
        if (digits.length === 11) {
            const grouped = digits.slice(0, 10).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
            return `${grouped}-${digits.slice(10)}`;
        }
        return formatNit(digits);
    }
    if (documentTypeCode === 'CE') {
        return raw.replace(/\D/g, '').slice(0, 7);
    }
    if (documentTypeCode === PASSPORT_DOCUMENT_TYPE_CODE) {
        const cleaned = raw.toUpperCase();
        const letters = cleaned.replace(/[^A-Z]/g, '').slice(0, 2);
        const digits = cleaned.replace(/\D/g, '').slice(0, 7);
        return letters + digits;
    }
    if (documentTypeCode && documentTypeCode in DIGITS_ONLY_MAX_LENGTH) {
        return raw.replace(/\D/g, '').slice(0, DIGITS_ONLY_MAX_LENGTH[documentTypeCode]);
    }
    return raw;
}

// The predicate for what counts as a "real" character for caret tracking: NIT/CE/CC/TI
// output only digits (any dots/dash are separators the mask inserts, not typed content),
// while passport output has no separators, so every letter/digit typed is real content.
// Anything else passes through unmasked, so every character is real content too.
function isMaskedChar(documentTypeCode: string | null | undefined, ch: string): boolean {
    if (documentTypeCode === PASSPORT_DOCUMENT_TYPE_CODE) return /[A-Za-z0-9]/.test(ch);
    if (documentTypeCode === NIT_DOCUMENT_TYPE_CODE || documentTypeCode === 'CE' || (documentTypeCode && documentTypeCode in DIGITS_ONLY_MAX_LENGTH)) {
        return /\d/.test(ch);
    }
    return true;
}

function countMaskedChars(value: string, upTo: number, documentTypeCode: string | null | undefined): number {
    let count = 0;
    for (let i = 0; i < Math.min(upTo, value.length); i += 1) {
        if (isMaskedChar(documentTypeCode, value[i] as string)) count += 1;
    }
    return count;
}

function caretAfterMaskedChars(value: string, count: number, documentTypeCode: string | null | undefined): number {
    if (count <= 0) return 0;
    let seen = 0;
    for (let i = 0; i < value.length; i += 1) {
        if (isMaskedChar(documentTypeCode, value[i] as string)) {
            seen += 1;
            if (seen === count) return i + 1;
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
    const caretChars = useRef<number | null>(null);
    const [text, setText] = useState(() => hydrateValue(value, documentTypeCode));

    useEffect(() => {
        const masked = hydrateValue(value, documentTypeCode);
        setText((current) => (current === masked ? current : masked));
        if (masked !== value) onValueChange(masked);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [documentTypeCode]);

    useEffect(() => {
        if (value === text) return;
        const hydrated = hydrateValue(value, documentTypeCode);
        setText(hydrated);
        if (hydrated !== value) onValueChange(hydrated);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value]);

    useLayoutEffect(() => {
        if (caretChars.current === null) return;
        const position = caretAfterMaskedChars(text, caretChars.current, documentTypeCode);
        caretChars.current = null;
        inputRef.current?.setSelectionRange(position, position);
    }, [text, documentTypeCode]);

    function handleChange(e: ChangeEvent<HTMLInputElement>) {
        const raw = e.target.value;
        const masked = maskValue(raw, documentTypeCode);
        caretChars.current = countMaskedChars(raw, e.target.selectionStart ?? raw.length, documentTypeCode);
        setText(masked);
        onValueChange(masked);
    }

    return (
        <Input
            ref={inputRef}
            type="text"
            inputMode={documentTypeCode === PASSPORT_DOCUMENT_TYPE_CODE ? 'text' : 'numeric'}
            value={text}
            onChange={handleChange}
            {...props}
        />
    );
}
