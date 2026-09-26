import {
  CUANDO,
  DOCUMENT_CATALOG_CODES,
  DONDE_SE_VE,
  QUOTE_DOCUMENT_CODE,
  RUT_DOCUMENT_CODE,
  isCuando,
  isDondeSeVe,
  type Cuando,
  type DondeSeVe,
  type WasteRequestCatalogs,
} from '@repo/shared';

export const LEGACY_DOCUMENT_TYPE_CODES = {
  requiredQuoteDocument: 'DOCUMENTO_REQUERIDO_COTIZACION',
  formTemplate: 'FORMATO_DESCARGABLE',
  dataPolicy: 'POLITICA_DATOS',
  approvalDocument: 'DOCUMENTO_APROBACION',
  signableDocument: 'DOCUMENTO_PARA_FIRMA',
} as const;

export const DOCUMENT_SOURCE_TYPE_CODES: readonly string[] = [
  DOCUMENT_CATALOG_CODES.clientDocument,
  DOCUMENT_CATALOG_CODES.deliverableDocument,
  ...Object.values(LEGACY_DOCUMENT_TYPE_CODES),
];

export type DocumentParameter = {
  code: string;
  attributes: Record<string, unknown>;
};

export type DocumentCatalogKey =
  | 'requiredDocument'
  | 'requiredQuoteDocument'
  | 'formTemplate'
  | 'dataPolicy'
  | 'approvalDocument'
  | 'signableDocument';

export type DerivedDocumentCatalogs<T> = Pick<
  WasteRequestCatalogs<T>,
  DocumentCatalogKey
>;

export type DocumentCatalogSources<T> = {
  clientDocument: T[];
  deliverableDocument: T[];
  legacy: Record<keyof typeof LEGACY_DOCUMENT_TYPE_CODES, T[]>;
};

export type LegacyDocumentFlags = {
  requiredAtIntake: boolean;
  supportDocument: boolean;
  visibleInQuote: boolean;
};

const FLAGS_BY_CUANDO: Record<
  Exclude<Cuando, 'COTIZACION_OBLIGATORIO'>,
  LegacyDocumentFlags
> = {
  SOLICITUD_OBLIGATORIO: {
    requiredAtIntake: true,
    supportDocument: false,
    visibleInQuote: false,
  },
  SOLICITUD_OPCIONAL: {
    requiredAtIntake: false,
    supportDocument: true,
    visibleInQuote: false,
  },
  COTIZACION_OPCIONAL: {
    requiredAtIntake: false,
    supportDocument: false,
    visibleInQuote: true,
  },
  AMBOS_OPCIONAL: {
    requiredAtIntake: false,
    supportDocument: true,
    visibleInQuote: true,
  },
  INTERNO: {
    requiredAtIntake: false,
    supportDocument: false,
    visibleInQuote: false,
  },
};

const DELIVERABLE_KEY_BY_DONDE_SE_VE: Record<DondeSeVe, DocumentCatalogKey> = {
  FORMULARIO: 'formTemplate',
  POLITICA_DATOS: 'dataPolicy',
  COTIZACION: 'approvalDocument',
  POR_SOLICITUD: 'signableDocument',
};

export function readLegacyFlags(
  attributes: Record<string, unknown> | null | undefined,
): LegacyDocumentFlags {
  return {
    requiredAtIntake: attributes?.requiredAtIntake !== false,
    supportDocument: attributes?.supportDocument === true,
    visibleInQuote: attributes?.visibleInQuote === true,
  };
}

function applyRutGuard(code: string, cuando: Cuando): Cuando {
  if (
    code === RUT_DOCUMENT_CODE &&
    cuando !== CUANDO.SOLICITUD_OBLIGATORIO &&
    cuando !== CUANDO.SOLICITUD_OPCIONAL
  ) {
    return CUANDO.SOLICITUD_OBLIGATORIO;
  }
  return cuando;
}

export function legacyFlagsToCuando(
  code: string,
  attributes: Record<string, unknown> | null | undefined,
): { cuando: Cuando; lossy: boolean } {
  if (code === QUOTE_DOCUMENT_CODE) {
    return { cuando: CUANDO.INTERNO, lossy: false };
  }
  const { requiredAtIntake, supportDocument, visibleInQuote } =
    readLegacyFlags(attributes);
  let cuando: Cuando;
  let lossy = false;
  if (requiredAtIntake) {
    cuando = CUANDO.SOLICITUD_OBLIGATORIO;
    lossy = supportDocument || visibleInQuote;
  } else if (supportDocument && visibleInQuote) {
    cuando = CUANDO.AMBOS_OPCIONAL;
  } else if (supportDocument) {
    cuando = CUANDO.SOLICITUD_OPCIONAL;
  } else if (visibleInQuote) {
    cuando = CUANDO.COTIZACION_OPCIONAL;
  } else {
    cuando = CUANDO.INTERNO;
  }
  const guarded = applyRutGuard(code, cuando);
  return { cuando: guarded, lossy: lossy || guarded !== cuando };
}

export function effectiveCuando(
  code: string,
  attributes: Record<string, unknown> | null | undefined,
): Cuando | null {
  if (code === QUOTE_DOCUMENT_CODE) return CUANDO.INTERNO;
  const stored = attributes?.cuando;
  if (!isCuando(stored)) return null;
  return applyRutGuard(code, stored);
}

function withAttributes<T extends DocumentParameter>(
  parameter: T,
  extra: Record<string, unknown>,
): T {
  return { ...parameter, attributes: { ...parameter.attributes, ...extra } };
}

function deriveClientDocument<T extends DocumentParameter>(
  parameter: T,
): { key: 'requiredDocument' | 'requiredQuoteDocument'; parameter: T } {
  const cuando = effectiveCuando(parameter.code, parameter.attributes);
  if (cuando === CUANDO.COTIZACION_OBLIGATORIO) {
    return {
      key: 'requiredQuoteDocument',
      parameter: withAttributes(parameter, {
        cuando,
        requiredAtIntake: false,
        supportDocument: false,
        visibleInQuote: false,
      }),
    };
  }
  if (cuando) {
    return {
      key: 'requiredDocument',
      parameter: withAttributes(parameter, {
        cuando,
        ...FLAGS_BY_CUANDO[cuando],
      }),
    };
  }
  return {
    key: 'requiredDocument',
    parameter: withAttributes(parameter, {
      ...readLegacyFlags(parameter.attributes),
      cuando: legacyFlagsToCuando(parameter.code, parameter.attributes).cuando,
    }),
  };
}

function hasUrl(parameter: DocumentParameter): boolean {
  const url = parameter.attributes?.url;
  return typeof url === 'string' && url.length > 0;
}

export function deriveDocumentCatalogs<T extends DocumentParameter>(
  sources: DocumentCatalogSources<T>,
): DerivedDocumentCatalogs<T> {
  const result: DerivedDocumentCatalogs<T> = {
    requiredDocument: [],
    requiredQuoteDocument: [],
    formTemplate: [],
    dataPolicy: [],
    approvalDocument: [],
    signableDocument: [],
  };

  for (const parameter of sources.clientDocument) {
    const derived = deriveClientDocument(parameter);
    result[derived.key].push(derived.parameter);
  }

  for (const parameter of sources.deliverableDocument) {
    const dondeSeVe = parameter.attributes?.dondeSeVe;
    if (!isDondeSeVe(dondeSeVe)) continue;
    if (dondeSeVe === DONDE_SE_VE.COTIZACION && !hasUrl(parameter)) continue;
    result[DELIVERABLE_KEY_BY_DONDE_SE_VE[dondeSeVe]].push(parameter);
  }

  for (const parameter of sources.legacy.requiredQuoteDocument) {
    result.requiredQuoteDocument.push(
      withAttributes(parameter, { cuando: CUANDO.COTIZACION_OBLIGATORIO }),
    );
  }
  const legacyDeliverables: [
    'formTemplate' | 'dataPolicy' | 'approvalDocument' | 'signableDocument',
    DondeSeVe,
  ][] = [
    ['formTemplate', DONDE_SE_VE.FORMULARIO],
    ['dataPolicy', DONDE_SE_VE.POLITICA_DATOS],
    ['approvalDocument', DONDE_SE_VE.COTIZACION],
    ['signableDocument', DONDE_SE_VE.POR_SOLICITUD],
  ];
  for (const [key, dondeSeVe] of legacyDeliverables) {
    for (const parameter of sources.legacy[key]) {
      result[key].push(withAttributes(parameter, { dondeSeVe }));
    }
  }

  return result;
}
