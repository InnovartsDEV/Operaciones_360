import type { CrewMemberDraft } from '@repo/shared';

export function mergeCrew(
    current: CrewMemberDraft[],
    toAdd: { name: string; documentNumber: string; role: string | null; email?: string | null }[],
): CrewMemberDraft[] {
    const existingDocs = new Set(current.map((m) => m.documentNumber));
    const additions = toAdd
        .filter((m) => !existingDocs.has(m.documentNumber))
        .map((m) => ({ name: m.name, documentNumber: m.documentNumber, role: m.role, email: m.email ?? null }));
    return [...current, ...additions];
}
