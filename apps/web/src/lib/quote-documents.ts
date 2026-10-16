import type { PublicQuoteDocument } from '@repo/shared';

export function groupByKind(documents: PublicQuoteDocument[]) {
    const byKind = new Map<string, PublicQuoteDocument[]>();
    for (const document of documents) {
        byKind.set(document.documentKind, [...(byKind.get(document.documentKind) ?? []), document]);
    }
    return byKind;
}
