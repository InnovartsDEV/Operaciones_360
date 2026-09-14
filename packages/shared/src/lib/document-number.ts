export function normalizeDocumentNumber(raw: string): string {
    const cleaned = raw.trim().replace(/[.\s]/g, '');
    const withoutDv = cleaned.replace(/-\d$/, '');
    return withoutDv.replace(/\D/g, '');
}

const NIT_DV_WEIGHTS = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];

export function nitVerificationDigit(baseDigits: string): number {
    const digits = baseDigits.replace(/\D/g, '');
    let sum = 0;
    for (let i = 0; i < digits.length; i += 1) {
        const weight = NIT_DV_WEIGHTS[i];
        if (weight === undefined) break;
        sum += Number(digits[digits.length - 1 - i]) * weight;
    }
    const remainder = sum % 11;
    return remainder < 2 ? remainder : 11 - remainder;
}

function splitNit(raw: string): { base: string; dv: string | null } | null {
    const cleaned = raw.trim().replace(/[.\s]/g, '');
    const match = /^(\d{8,10})(?:-(\d))?$/.exec(cleaned);
    if (!match?.[1]) return null;
    return { base: match[1], dv: match[2] ?? null };
}

export function formatNit(raw: string): string {
    const parts = splitNit(raw);
    if (!parts) return raw;
    let { base, dv } = parts;
    // Bare digits are ambiguous: a 10th digit could belong to the base or be the
    // check digit. Companies use a 9-digit base, so treat the extra one as the DV.
    if (dv === null && base.length > 9) {
        dv = base.slice(9);
        base = base.slice(0, 9);
    }
    const grouped = base.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `${grouped}-${dv ?? nitVerificationDigit(base)}`;
}

export function isValidNit(raw: string): boolean {
    const parts = splitNit(raw);
    if (!parts || parts.dv === null) return false;
    return Number(parts.dv) === nitVerificationDigit(parts.base);
}

export function formatStoredNit(raw: string): string {
    const cleaned = raw.trim().replace(/[.\s]/g, '');
    if (/-\d$/.test(cleaned)) return formatNit(cleaned);
    const digits = cleaned.replace(/\D/g, '');
    if (!/^\d{8,10}$/.test(digits) || digits !== cleaned) return raw;
    const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `${grouped}-${nitVerificationDigit(digits)}`;
}

export function isValidCedula(raw: string): boolean {
    return /^\d{6,10}$/.test(raw.trim());
}

type DocumentNumberRule = {
    test: (value: string) => boolean;
    message: string;
};

export const DOCUMENT_NUMBER_RULES: Record<string, DocumentNumberRule> = {
    NIT: {
        test: isValidNit,
        message:
            'El NIT debe tener el formato 900.123.456-8 y un dígito de verificación válido.',
    },
    CC: {
        test: isValidCedula,
        message: 'La cédula de ciudadanía debe tener entre 6 y 10 dígitos.',
    },
    CE: {
        test: (value) => /^\d{7}$/.test(value.trim()),
        message: 'La cédula de extranjería debe tener 7 dígitos.',
    },
    TI: {
        test: (value) => /^\d{6,11}$/.test(value.trim()),
        message: 'La tarjeta de identidad debe tener entre 6 y 11 dígitos.',
    },
    PP: {
        test: (value) => /^[A-Za-z]{2}\d{7}$/.test(value.trim()),
        message: 'El pasaporte debe tener el formato AA0000000 (2 letras seguidas de 7 números).',
    },
};

export function documentNumberError(
    code: string | null | undefined,
    value: string,
): string | null {
    if (!code || !value.trim()) return null;
    const rule = DOCUMENT_NUMBER_RULES[code];
    if (!rule) return null;
    return rule.test(value) ? null : rule.message;
}

export const CLIENT_DOCUMENT_INVALID_MESSAGE =
    'Ingresa un NIT válido (900.123.456-8) o una cédula de 6 a 10 dígitos.';

export function isValidClientDocument(raw: string): boolean {
    const value = raw.trim();
    if (!value) return false;
    return isValidNit(value) || isValidCedula(value);
}
