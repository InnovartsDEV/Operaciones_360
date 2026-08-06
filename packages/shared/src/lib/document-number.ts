// Normalizes Colombian document numbers for matching: strips separators
// and a trailing check digit when present as `-N` (NIT form `900.123.456-7`
// → `900123456`). Cédulas without a DV keep all digits.
export function normalizeDocumentNumber(raw: string): string {
    const cleaned = raw.trim().replace(/[.\s]/g, '');
    const withoutDv = cleaned.replace(/-\d$/, '');
    return withoutDv.replace(/\D/g, '');
}
