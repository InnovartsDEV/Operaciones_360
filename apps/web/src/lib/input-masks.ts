const DIGITS_ONLY_MAX_LENGTH: Record<string, number> = { CC: 10, CE: 7, TI: 11 };
const DEFAULT_DIGITS_MAX_LENGTH = 15;
const NIT_MAX_LENGTH = 14;

export function sanitizeDigits(raw: string, maxLength?: number): string {
    const digits = raw.replace(/\D/g, '');
    return maxLength === undefined ? digits : digits.slice(0, maxLength);
}

export function sanitizeNit(raw: string, maxLength = NIT_MAX_LENGTH): string {
    return raw.replace(/[^\d.-]/g, '').slice(0, maxLength);
}

function sanitizePassport(raw: string): string {
    let result = '';
    for (const ch of raw.toUpperCase()) {
        if (result.length < 2) {
            if (/[A-Z]/.test(ch)) result += ch;
        } else if (result.length < 9 && /\d/.test(ch)) {
            result += ch;
        }
    }
    return result;
}

export function sanitizeDocumentNumber(typeCode: string | null | undefined, raw: string): string {
    const code = typeCode?.toUpperCase();
    if (code === 'PASAPORTE' || code === 'PP') return sanitizePassport(raw);
    if (code === 'NIT') return sanitizeNit(raw);
    return sanitizeDigits(raw, (code && DIGITS_ONLY_MAX_LENGTH[code]) || DEFAULT_DIGITS_MAX_LENGTH);
}

export function documentNumberInputMode(typeCode: string | null | undefined): 'text' | 'numeric' {
    const code = typeCode?.toUpperCase();
    return code === 'PASAPORTE' || code === 'PP' ? 'text' : 'numeric';
}

export function sanitizePlate(raw: string): string {
    let result = '';
    for (const ch of raw.toUpperCase()) {
        if (result.length < 3) {
            if (/[A-Z]/.test(ch)) result += ch;
        } else if (result.length < 6 && /\d/.test(ch)) {
            result += ch;
        }
    }
    return result;
}
