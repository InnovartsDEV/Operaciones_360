import type { WasteRequestDocument } from '@repo/shared';

const QUOTE_CONTRACT_KINDS = ['COTIZACION', 'CONTRATO'];

export function isQuoteContractDocument(document: WasteRequestDocument) {
    return QUOTE_CONTRACT_KINDS.includes(document.documentKind);
}

export function splitQuoteContractDocuments(documents: WasteRequestDocument[] | undefined) {
    const all = documents ?? [];
    const quoteContract = all
        .filter(isQuoteContractDocument)
        .sort(
            (a, b) =>
                QUOTE_CONTRACT_KINDS.indexOf(a.documentKind) -
                QUOTE_CONTRACT_KINDS.indexOf(b.documentKind),
        );
    const others = all.filter((doc) => !isQuoteContractDocument(doc));
    return { quoteContract, others };
}
