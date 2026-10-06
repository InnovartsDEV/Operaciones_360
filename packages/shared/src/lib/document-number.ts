export function normalizeDocumentNumber(raw: string): string {
    const cleaned = raw.trim().replace(/[.\s]/g, '');
    const withoutDv = cleaned.replace(/-\d$/, '');
    return withoutDv.replace(/\D/g, '');
}

function splitNit(raw: string): { base: string; dv: string | null } | null {
    const cleaned = raw.trim().replace(/[.\s]/g, '');
    const match = /^(\d{8,10})(?:-(\d))?$/.exec(cleaned);
    if (!match?.[1]) return null;
    return { base: match[1], dv: match[2] ?? null };
}

export function isValidNit(raw: string): boolean {
    return splitNit(raw) !== null;
}

export function isValidCedula(raw: string): boolean {
    return /^\d{6,10}$/.test(raw.trim());
}

type DocumentNumberRule = {
    test: (value: string) => boolean;
    message: string;
};

export const DOCUMENT_NUMBER_RULES: Record<string, DocumentNumberRule> = {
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

export const NIT_INVALID_MESSAGE = 'Ingresa un NIT válido (900.123.456-8).';

export function isValidClientDocument(raw: string): boolean {
    const value = raw.trim();
    if (!value) return false;
    return isValidNit(value) || isValidCedula(value);
}

export function normalizeTypedDocumentNumber(
    typeDocument: string | null | undefined,
    numberDocument: string,
): string {
    const trimmed = numberDocument.trim();
    return typeDocument === 'PASAPORTE' ? trimmed.toUpperCase() : trimmed;
}
