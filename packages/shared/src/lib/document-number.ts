export function normalizeDocumentNumber(raw: string): string {
    const cleaned = raw.trim().replace(/[.\s]/g, '');
    const withoutDv = cleaned.replace(/-\d$/, '');
    return withoutDv.replace(/\D/g, '');
}
