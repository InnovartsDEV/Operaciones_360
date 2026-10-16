import type { PublicQuoteDocument } from '@repo/shared';

export function groupByKind(documents: PublicQuoteDocument[]) {
    const byKind = new Map<string, PublicQuoteDocument[]>();
    for (const document of documents) {
        byKind.set(document.documentKind, [...(byKind.get(document.documentKind) ?? []), document]);
    }
    return byKind;
}

export function requiredQuoteDocumentsHint(documents: { templateUrl: string | null }[]) {
    const withTemplate = documents.filter((doc) => doc.templateUrl).length;
    if (withTemplate === 0) return 'Carga estos documentos para poder autorizar la cotización.';
    if (withTemplate === documents.length)
        return 'Descarga cada documento, fírmalo y carga aquí la versión firmada.';
    return 'Descarga y firma los documentos que tienen plantilla; los demás cárgalos directamente.';
}

export function quoteDocumentUploadLabel(doc: { templateUrl: string | null }) {
    return doc.templateUrl ? 'Cargar firmado' : 'Cargar';
}
