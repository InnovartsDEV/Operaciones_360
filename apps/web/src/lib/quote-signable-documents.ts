import { CUANDO, DOCUMENT_CATALOG_CODES, type Cuando, type Parameter } from '@repo/shared';

export const QUOTE_SIGNABLE_DOCUMENT_TYPE_CODE = DOCUMENT_CATALOG_CODES.clientDocument;

const SIGNABLE_CUANDO: readonly Cuando[] = [
    CUANDO.COTIZACION_OBLIGATORIO,
    CUANDO.COTIZACION_OPCIONAL,
    CUANDO.AMBOS_OPCIONAL,
];

export type QuoteSignableDocumentRow = {
    id: string;
    name: string;
    code: string;
    active: boolean;
    required: boolean;
    templateUrl: string | null;
    alsoAtIntake: boolean;
};

function cuandoOf(parameter: Pick<Parameter, 'attributes'>): Cuando | null {
    const value = parameter.attributes?.cuando;
    return typeof value === 'string' && (SIGNABLE_CUANDO as string[]).includes(value) ? (value as Cuando) : null;
}

export function isQuoteSignableDocument(parameter: Pick<Parameter, 'attributes'>): boolean {
    return cuandoOf(parameter) !== null;
}

export function toQuoteSignableDocumentRow(parameter: Parameter): QuoteSignableDocumentRow {
    const cuando = cuandoOf(parameter);
    const url = parameter.attributes?.url;
    return {
        id: parameter.id,
        name: parameter.name,
        code: parameter.code,
        active: parameter.active,
        required: cuando === CUANDO.COTIZACION_OBLIGATORIO,
        templateUrl: typeof url === 'string' && url ? url : null,
        alsoAtIntake: cuando === CUANDO.AMBOS_OPCIONAL,
    };
}

export function buildQuoteSignableDocumentAttributes({
    previous,
    required,
    templateUrl,
}: {
    previous?: Record<string, unknown> | null;
    required: boolean;
    templateUrl: string;
}): Record<string, unknown> {
    const keepBoth = !required && previous?.cuando === CUANDO.AMBOS_OPCIONAL;
    return {
        ...(previous ?? {}),
        cuando: required ? CUANDO.COTIZACION_OBLIGATORIO : keepBoth ? CUANDO.AMBOS_OPCIONAL : CUANDO.COTIZACION_OPCIONAL,
        maxFiles: 1,
        url: templateUrl,
    };
}

export function documentCodeFromName(name: string): string {
    return name
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toUpperCase()
        .trim()
        .replace(/\s+/g, '_')
        .replace(/[^A-Z0-9_]/g, '')
        .replace(/_+/g, '_')
        .replace(/^_|_$/g, '');
}
