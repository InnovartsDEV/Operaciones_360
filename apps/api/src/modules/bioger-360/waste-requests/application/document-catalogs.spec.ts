import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../../../prisma/prisma.service';
import {
  CUANDO_VALUES,
  DONDE_SE_VE_VALUES,
  isSupportDocument,
} from '@repo/shared';
import type { Parameter } from '../../../parameters/domain/entities/parameter.entity';
import type { ParameterType } from '../../../parameters/domain/entities/parameter-type.entity';
import type { ParametersService } from '../../../parameters/application/parameters.service';
import type { ParameterTypesService } from '../../../parameters/application/parameter-types.service';
import {
  deriveDocumentCatalogs,
  effectiveCuando,
  legacyFlagsToCuando,
  readLegacyFlags,
  type DocumentCatalogKey,
  type DocumentCatalogSources,
} from './document-catalogs';
import {
  WasteRequestCatalogsService,
  type WasteRequestCatalogs,
} from './waste-request-catalogs.service';

type Fixture = { code: string; attributes: Record<string, unknown> };

const DOCUMENT_KEYS: DocumentCatalogKey[] = [
  'requiredDocument',
  'requiredQuoteDocument',
  'formTemplate',
  'dataPolicy',
  'approvalDocument',
  'signableDocument',
];

function param(
  code: string,
  attributes: Record<string, unknown> = {},
  overrides: Partial<Parameter> = {},
): Parameter {
  return {
    id: `id-${code}`,
    parameterTypeId: 'type',
    organizationId: 'org-1',
    code,
    name: `Nombre ${code}`,
    description: null,
    active: true,
    attributes,
    deletedAt: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

function sources(
  partial: Partial<Omit<DocumentCatalogSources<Fixture>, 'legacy'>> & {
    legacy?: Partial<DocumentCatalogSources<Fixture>['legacy']>;
  },
): DocumentCatalogSources<Fixture> {
  return {
    clientDocument: partial.clientDocument ?? [],
    deliverableDocument: partial.deliverableDocument ?? [],
    legacy: {
      requiredQuoteDocument: [],
      formTemplate: [],
      dataPolicy: [],
      approvalDocument: [],
      signableDocument: [],
      ...partial.legacy,
    },
  };
}

function codes(list: Fixture[]): string[] {
  return list.map((p) => p.code);
}

const helpers = new WasteRequestCatalogsService(
  {} as ParameterTypesService,
  {} as ParametersService,
  { get: () => undefined } as unknown as ConfigService,
  {} as PrismaService,
);

function asCatalogs(
  documents: Partial<Record<DocumentCatalogKey, Fixture[]>>,
): WasteRequestCatalogs {
  const empty = {
    documentType: [],
    wasteType: [],
    measurementUnit: [],
    vehicleType: [],
    pickupFrequency: [],
    requiredDocument: [],
    requiredQuoteDocument: [],
    formTemplate: [],
    dataPolicy: [],
    approvalDocument: [],
    signableDocument: [],
  };
  const catalogs: Record<string, Parameter[]> = { ...empty };
  for (const key of DOCUMENT_KEYS) {
    catalogs[key] = (documents[key] ?? []).map((p) =>
      param(p.code, p.attributes),
    );
  }
  return catalogs as unknown as WasteRequestCatalogs;
}

function summarize(catalogs: WasteRequestCatalogs) {
  const allDocumentCodes = [
    ...new Set(DOCUMENT_KEYS.flatMap((key) => codes(catalogs[key]))),
  ];
  return {
    keys: Object.fromEntries(
      DOCUMENT_KEYS.map((key) => [key, codes(catalogs[key])]),
    ),
    flags: Object.fromEntries(
      catalogs.requiredDocument.map((p) => [
        p.code,
        {
          ...readLegacyFlags(p.attributes),
          isSupportDocument: isSupportDocument(p.attributes),
        },
      ]),
    ),
    requiredDocumentCodes: helpers.requiredDocumentCodes(catalogs),
    documentKindCodes: helpers.documentKindCodes(catalogs),
    optionalQuoteDocumentCodes: helpers.optionalQuoteDocumentCodes(catalogs),
    requiredQuoteDocumentCodes: helpers.requiredQuoteDocumentCodes(catalogs),
    signableDocumentCodes: helpers.signableDocumentCodes(catalogs),
    documentMaxFiles: Object.fromEntries(
      allDocumentCodes.map((code) => [
        code,
        helpers.documentMaxFiles(catalogs, code),
      ]),
    ),
    quoteDocumentMaxFiles: Object.fromEntries(
      allDocumentCodes.map((code) => [
        code,
        helpers.quoteDocumentMaxFiles(catalogs, code),
      ]),
    ),
    approvalUrls: catalogs.approvalDocument.map((p) => p.attributes.url),
  };
}

const APPROVAL_URL = '8e4be5db-68e0-4e0d-9977-1cf3907494a6.pdf';
const OPTIONAL_LEGACY = {
  visibleInQuote: true,
  supportDocument: true,
  requiredAtIntake: false,
};

const LOCAL_BEFORE_MIGRATION = {
  requiredDocument: [
    { code: 'RUT', attributes: {} },
    { code: 'CAMARA_COMERCIO', attributes: {} },
    { code: 'CEDULA_REP_LEGAL', attributes: {} },
    { code: 'CERTIFICACION_BANCARIA', attributes: {} },
    {
      code: 'COTIZACION',
      attributes: { maxFiles: 3, requiredAtIntake: false },
    },
    { code: 'SOPORTE', attributes: { ...OPTIONAL_LEGACY } },
    { code: 'POLITICA_TRATAMIENTO_DATOS', attributes: { ...OPTIONAL_LEGACY } },
    { code: 'AUTORIZACION_DATACREDITO', attributes: { ...OPTIONAL_LEGACY } },
  ],
  approvalDocument: [{ code: 'test', attributes: { url: APPROVAL_URL } }],
};

const LOCAL_AFTER_MIGRATION = {
  clientDocument: [
    { code: 'RUT', attributes: { cuando: 'SOLICITUD_OBLIGATORIO' } },
    {
      code: 'CAMARA_COMERCIO',
      attributes: { cuando: 'SOLICITUD_OBLIGATORIO' },
    },
    {
      code: 'CEDULA_REP_LEGAL',
      attributes: { cuando: 'SOLICITUD_OBLIGATORIO' },
    },
    {
      code: 'CERTIFICACION_BANCARIA',
      attributes: { cuando: 'SOLICITUD_OBLIGATORIO' },
    },
    {
      code: 'COTIZACION',
      attributes: { cuando: 'INTERNO', maxFiles: 3, requiredAtIntake: false },
    },
    {
      code: 'SOPORTE',
      attributes: { cuando: 'AMBOS_OPCIONAL', ...OPTIONAL_LEGACY },
    },
    {
      code: 'POLITICA_TRATAMIENTO_DATOS',
      attributes: { cuando: 'AMBOS_OPCIONAL', ...OPTIONAL_LEGACY },
    },
    {
      code: 'AUTORIZACION_DATACREDITO',
      attributes: { cuando: 'AMBOS_OPCIONAL', ...OPTIONAL_LEGACY },
    },
  ],
  deliverableDocument: [
    {
      code: 'test',
      attributes: { url: APPROVAL_URL, dondeSeVe: 'COTIZACION' },
    },
  ],
};

const REQUIRED = {
  requiredAtIntake: true,
  supportDocument: false,
  visibleInQuote: false,
  isSupportDocument: false,
};
const OPTIONAL = {
  requiredAtIntake: false,
  supportDocument: true,
  visibleInQuote: true,
  isSupportDocument: true,
};
const INTERNAL = {
  requiredAtIntake: false,
  supportDocument: false,
  visibleInQuote: false,
  isSupportDocument: false,
};
const ALL_CODES = [
  'RUT',
  'CAMARA_COMERCIO',
  'CEDULA_REP_LEGAL',
  'CERTIFICACION_BANCARIA',
  'COTIZACION',
  'SOPORTE',
  'POLITICA_TRATAMIENTO_DATOS',
  'AUTORIZACION_DATACREDITO',
];

const OLD_BEHAVIOUR_SNAPSHOT = {
  keys: {
    requiredDocument: ALL_CODES,
    requiredQuoteDocument: [],
    formTemplate: [],
    dataPolicy: [],
    approvalDocument: ['test'],
    signableDocument: [],
  },
  flags: {
    RUT: REQUIRED,
    CAMARA_COMERCIO: REQUIRED,
    CEDULA_REP_LEGAL: REQUIRED,
    CERTIFICACION_BANCARIA: REQUIRED,
    COTIZACION: INTERNAL,
    SOPORTE: OPTIONAL,
    POLITICA_TRATAMIENTO_DATOS: OPTIONAL,
    AUTORIZACION_DATACREDITO: OPTIONAL,
  },
  requiredDocumentCodes: [
    'RUT',
    'CAMARA_COMERCIO',
    'CEDULA_REP_LEGAL',
    'CERTIFICACION_BANCARIA',
  ],
  documentKindCodes: ALL_CODES,
  optionalQuoteDocumentCodes: [
    'SOPORTE',
    'POLITICA_TRATAMIENTO_DATOS',
    'AUTORIZACION_DATACREDITO',
  ],
  requiredQuoteDocumentCodes: [],
  signableDocumentCodes: [],
  documentMaxFiles: {
    RUT: 1,
    CAMARA_COMERCIO: 1,
    CEDULA_REP_LEGAL: 1,
    CERTIFICACION_BANCARIA: 1,
    COTIZACION: 3,
    SOPORTE: 1,
    POLITICA_TRATAMIENTO_DATOS: 1,
    AUTORIZACION_DATACREDITO: 1,
    test: 1,
  },
  quoteDocumentMaxFiles: {
    RUT: 1,
    CAMARA_COMERCIO: 1,
    CEDULA_REP_LEGAL: 1,
    CERTIFICACION_BANCARIA: 1,
    COTIZACION: 3,
    SOPORTE: 1,
    POLITICA_TRATAMIENTO_DATOS: 1,
    AUTORIZACION_DATACREDITO: 1,
    test: 1,
  },
  approvalUrls: [APPROVAL_URL],
};

describe('deriveDocumentCatalogs', () => {
  describe('cuando (catálogo A)', () => {
    it.each([
      ['SOLICITUD_OBLIGATORIO', 'requiredDocument', true, false, false],
      ['SOLICITUD_OPCIONAL', 'requiredDocument', false, true, false],
      ['COTIZACION_OPCIONAL', 'requiredDocument', false, false, true],
      ['AMBOS_OPCIONAL', 'requiredDocument', false, true, true],
      ['INTERNO', 'requiredDocument', false, false, false],
    ] as const)(
      '%s va a %s con banderas legacy derivadas',
      (cuando, key, requiredAtIntake, supportDocument, visibleInQuote) => {
        const result = deriveDocumentCatalogs(
          sources({
            clientDocument: [
              {
                code: 'DOC',
                attributes: {
                  cuando,
                  maxFiles: 4,
                  requiredAtIntake: !requiredAtIntake,
                  supportDocument: !supportDocument,
                  visibleInQuote: !visibleInQuote,
                },
              },
            ],
          }),
        );
        expect(codes(result[key])).toEqual(['DOC']);
        expect(result.requiredQuoteDocument).toEqual([]);
        expect(result[key][0].attributes).toEqual({
          cuando,
          maxFiles: 4,
          requiredAtIntake,
          supportDocument,
          visibleInQuote,
        });
      },
    );

    it('COTIZACION_OBLIGATORIO va a requiredQuoteDocument y conserva maxFiles', () => {
      const result = deriveDocumentCatalogs(
        sources({
          clientDocument: [
            {
              code: 'CONTRATO',
              attributes: { cuando: 'COTIZACION_OBLIGATORIO', maxFiles: 2 },
            },
          ],
        }),
      );
      expect(codes(result.requiredQuoteDocument)).toEqual(['CONTRATO']);
      expect(result.requiredDocument).toEqual([]);
      expect(result.requiredQuoteDocument[0].attributes.maxFiles).toBe(2);
      expect(
        helpers.quoteDocumentMaxFiles(
          asCatalogs({ requiredQuoteDocument: result.requiredQuoteDocument }),
          'CONTRATO',
        ),
      ).toBe(2);
    });

    it('cubre los 6 valores de cuando', () => {
      const result = deriveDocumentCatalogs(
        sources({
          clientDocument: CUANDO_VALUES.map((cuando) => ({
            code: cuando,
            attributes: { cuando },
          })),
        }),
      );
      expect(codes(result.requiredDocument)).toEqual([
        'SOLICITUD_OBLIGATORIO',
        'SOLICITUD_OPCIONAL',
        'COTIZACION_OPCIONAL',
        'AMBOS_OPCIONAL',
        'INTERNO',
      ]);
      expect(codes(result.requiredQuoteDocument)).toEqual([
        'COTIZACION_OBLIGATORIO',
      ]);
    });
  });

  describe('guardas', () => {
    it.each(CUANDO_VALUES)(
      'COTIZACION con cuando %s siempre queda INTERNO en requiredDocument',
      (cuando) => {
        const result = deriveDocumentCatalogs(
          sources({
            clientDocument: [
              { code: 'COTIZACION', attributes: { cuando, maxFiles: 3 } },
            ],
          }),
        );
        expect(codes(result.requiredDocument)).toEqual(['COTIZACION']);
        expect(result.requiredDocument[0].attributes).toMatchObject({
          cuando: 'INTERNO',
          maxFiles: 3,
          requiredAtIntake: false,
          supportDocument: false,
          visibleInQuote: false,
        });
      },
    );

    it('COTIZACION sin cuando también se fuerza a INTERNO', () => {
      const result = deriveDocumentCatalogs(
        sources({
          clientDocument: [
            { code: 'COTIZACION', attributes: { visibleInQuote: true } },
          ],
        }),
      );
      expect(result.requiredDocument[0].attributes).toMatchObject({
        cuando: 'INTERNO',
        visibleInQuote: false,
      });
    });

    it.each([
      ['SOLICITUD_OBLIGATORIO', 'SOLICITUD_OBLIGATORIO'],
      ['SOLICITUD_OPCIONAL', 'SOLICITUD_OPCIONAL'],
      ['COTIZACION_OBLIGATORIO', 'SOLICITUD_OBLIGATORIO'],
      ['COTIZACION_OPCIONAL', 'SOLICITUD_OBLIGATORIO'],
      ['AMBOS_OPCIONAL', 'SOLICITUD_OBLIGATORIO'],
      ['INTERNO', 'SOLICITUD_OBLIGATORIO'],
    ])(
      'RUT con cuando %s queda en requiredDocument como %s',
      (stored, expected) => {
        const result = deriveDocumentCatalogs(
          sources({
            clientDocument: [{ code: 'RUT', attributes: { cuando: stored } }],
          }),
        );
        expect(codes(result.requiredDocument)).toEqual(['RUT']);
        expect(result.requiredQuoteDocument).toEqual([]);
        expect(result.requiredDocument[0].attributes.cuando).toBe(expected);
      },
    );
  });

  describe('fallback a banderas legacy', () => {
    it.each([
      [{}, 'SOLICITUD_OBLIGATORIO', true, false, false],
      [{ cuando: 'DESCONOCIDO' }, 'SOLICITUD_OBLIGATORIO', true, false, false],
      [{ requiredAtIntake: false }, 'INTERNO', false, false, false],
      [
        { requiredAtIntake: false, supportDocument: true },
        'SOLICITUD_OPCIONAL',
        false,
        true,
        false,
      ],
      [
        { requiredAtIntake: false, visibleInQuote: true },
        'COTIZACION_OPCIONAL',
        false,
        false,
        true,
      ],
      [
        {
          requiredAtIntake: false,
          supportDocument: true,
          visibleInQuote: true,
        },
        'AMBOS_OPCIONAL',
        false,
        true,
        true,
      ],
      [
        { supportDocument: true, visibleInQuote: true },
        'SOLICITUD_OBLIGATORIO',
        true,
        true,
        true,
      ],
    ])(
      'atributos %j conservan sus banderas y se etiquetan como %s',
      (
        attributes,
        cuando,
        requiredAtIntake,
        supportDocument,
        visibleInQuote,
      ) => {
        const result = deriveDocumentCatalogs(
          sources({ clientDocument: [{ code: 'DOC', attributes }] }),
        );
        expect(codes(result.requiredDocument)).toEqual(['DOC']);
        expect(result.requiredDocument[0].attributes).toMatchObject({
          cuando,
          requiredAtIntake,
          supportDocument,
          visibleInQuote,
        });
      },
    );

    it('lee los tipos legacy si siguen vivos', () => {
      const result = deriveDocumentCatalogs(
        sources({
          legacy: {
            requiredQuoteDocument: [{ code: 'Q', attributes: { maxFiles: 2 } }],
            formTemplate: [{ code: 'F', attributes: { url: 'f.pdf' } }],
            dataPolicy: [{ code: 'P', attributes: { url: 'p.pdf' } }],
            approvalDocument: [{ code: 'A', attributes: { url: 'a.pdf' } }],
            signableDocument: [{ code: 'S', attributes: { maxFiles: 5 } }],
          },
        }),
      );
      expect(codes(result.requiredQuoteDocument)).toEqual(['Q']);
      expect(result.requiredQuoteDocument[0].attributes).toEqual({
        maxFiles: 2,
        cuando: 'COTIZACION_OBLIGATORIO',
      });
      expect(codes(result.formTemplate)).toEqual(['F']);
      expect(codes(result.dataPolicy)).toEqual(['P']);
      expect(codes(result.approvalDocument)).toEqual(['A']);
      expect(codes(result.signableDocument)).toEqual(['S']);
      expect(result.signableDocument[0].attributes).toEqual({
        maxFiles: 5,
        dondeSeVe: 'POR_SOLICITUD',
      });
    });
  });

  describe('dondeSeVe (catálogo B)', () => {
    it.each([
      ['FORMULARIO', 'formTemplate'],
      ['POLITICA_DATOS', 'dataPolicy'],
      ['COTIZACION', 'approvalDocument'],
      ['POR_SOLICITUD', 'signableDocument'],
    ] as const)('%s va a %s', (dondeSeVe, key) => {
      const result = deriveDocumentCatalogs(
        sources({
          deliverableDocument: [
            { code: 'B', attributes: { dondeSeVe, url: 'x.pdf', maxFiles: 2 } },
          ],
        }),
      );
      expect(codes(result[key])).toEqual(['B']);
      for (const other of DOCUMENT_KEYS.filter((k) => k !== key)) {
        expect(result[other]).toEqual([]);
      }
    });

    it('cubre los 4 valores de dondeSeVe', () => {
      expect(DONDE_SE_VE_VALUES).toEqual([
        'FORMULARIO',
        'POLITICA_DATOS',
        'COTIZACION',
        'POR_SOLICITUD',
      ]);
    });

    it('COTIZACION sin url no se envía como aprobación', () => {
      const result = deriveDocumentCatalogs(
        sources({
          deliverableDocument: [
            { code: 'B', attributes: { dondeSeVe: 'COTIZACION' } },
            { code: 'C', attributes: { dondeSeVe: 'COTIZACION', url: '' } },
          ],
        }),
      );
      expect(result.approvalDocument).toEqual([]);
    });

    it('POR_SOLICITUD usa maxFiles', () => {
      const result = deriveDocumentCatalogs(
        sources({
          deliverableDocument: [
            {
              code: 'CONTRATO',
              attributes: { dondeSeVe: 'POR_SOLICITUD', maxFiles: 4 },
            },
          ],
        }),
      );
      expect(
        helpers.signableDocumentMaxFiles(
          asCatalogs({ signableDocument: result.signableDocument }),
          'CONTRATO',
        ),
      ).toBe(4);
    });

    it('sin dondeSeVe válido se ignora', () => {
      const result = deriveDocumentCatalogs(
        sources({
          deliverableDocument: [
            { code: 'X', attributes: {} },
            { code: 'Y', attributes: { dondeSeVe: 'OTRO' } },
          ],
        }),
      );
      for (const key of DOCUMENT_KEYS) expect(result[key]).toEqual([]);
    });
  });

  describe('equivalencia con los 9 parámetros locales', () => {
    it('el cargador antiguo produce el snapshot', () => {
      expect(summarize(asCatalogs(LOCAL_BEFORE_MIGRATION))).toEqual(
        OLD_BEHAVIOUR_SNAPSHOT,
      );
    });

    it('los datos migrados derivan el mismo snapshot', () => {
      const derived = deriveDocumentCatalogs(
        sources({
          clientDocument: LOCAL_AFTER_MIGRATION.clientDocument,
          deliverableDocument: LOCAL_AFTER_MIGRATION.deliverableDocument,
        }),
      );
      expect(summarize(asCatalogs(derived))).toEqual(OLD_BEHAVIOUR_SNAPSHOT);
    });

    it('los datos migrados sin banderas legacy derivan el mismo snapshot', () => {
      const derived = deriveDocumentCatalogs(
        sources({
          clientDocument: LOCAL_AFTER_MIGRATION.clientDocument.map((p) => ({
            code: p.code,
            attributes: Object.fromEntries(
              Object.entries(p.attributes).filter(
                ([name]) =>
                  ![
                    'requiredAtIntake',
                    'supportDocument',
                    'visibleInQuote',
                  ].includes(name),
              ),
            ),
          })),
          deliverableDocument: LOCAL_AFTER_MIGRATION.deliverableDocument,
        }),
      );
      expect(summarize(asCatalogs(derived))).toEqual(OLD_BEHAVIOUR_SNAPSHOT);
    });

    it('los datos sin migrar pasan por el cargador tolerante al mismo snapshot', () => {
      const derived = deriveDocumentCatalogs(
        sources({
          clientDocument: LOCAL_BEFORE_MIGRATION.requiredDocument,
          legacy: { approvalDocument: LOCAL_BEFORE_MIGRATION.approvalDocument },
        }),
      );
      expect(summarize(asCatalogs(derived))).toEqual(OLD_BEHAVIOUR_SNAPSHOT);
    });

    it('el mapeo legacy de los parámetros locales coincide con el plan', () => {
      expect(
        Object.fromEntries(
          LOCAL_BEFORE_MIGRATION.requiredDocument.map((p) => [
            p.code,
            legacyFlagsToCuando(p.code, p.attributes),
          ]),
        ),
      ).toEqual({
        RUT: { cuando: 'SOLICITUD_OBLIGATORIO', lossy: false },
        CAMARA_COMERCIO: { cuando: 'SOLICITUD_OBLIGATORIO', lossy: false },
        CEDULA_REP_LEGAL: { cuando: 'SOLICITUD_OBLIGATORIO', lossy: false },
        CERTIFICACION_BANCARIA: {
          cuando: 'SOLICITUD_OBLIGATORIO',
          lossy: false,
        },
        COTIZACION: { cuando: 'INTERNO', lossy: false },
        SOPORTE: { cuando: 'AMBOS_OPCIONAL', lossy: false },
        POLITICA_TRATAMIENTO_DATOS: { cuando: 'AMBOS_OPCIONAL', lossy: false },
        AUTORIZACION_DATACREDITO: { cuando: 'AMBOS_OPCIONAL', lossy: false },
      });
    });
  });
});

describe('legacyFlagsToCuando', () => {
  it.each([
    [{}, 'SOLICITUD_OBLIGATORIO', false],
    [{ requiredAtIntake: true }, 'SOLICITUD_OBLIGATORIO', false],
    [{ supportDocument: true }, 'SOLICITUD_OBLIGATORIO', true],
    [{ visibleInQuote: true }, 'SOLICITUD_OBLIGATORIO', true],
    [{ requiredAtIntake: false }, 'INTERNO', false],
    [
      { requiredAtIntake: false, supportDocument: true },
      'SOLICITUD_OPCIONAL',
      false,
    ],
    [
      { requiredAtIntake: false, visibleInQuote: true },
      'COTIZACION_OPCIONAL',
      false,
    ],
    [
      { requiredAtIntake: false, supportDocument: true, visibleInQuote: true },
      'AMBOS_OPCIONAL',
      false,
    ],
  ])('%j -> %s (pérdida: %s)', (attributes, cuando, lossy) => {
    expect(legacyFlagsToCuando('DOC', attributes)).toEqual({ cuando, lossy });
  });

  it('COTIZACION siempre es INTERNO', () => {
    expect(
      legacyFlagsToCuando('COTIZACION', {
        supportDocument: true,
        visibleInQuote: true,
      }),
    ).toEqual({ cuando: 'INTERNO', lossy: false });
  });

  it('RUT no puede quedar fuera de la solicitud y se avisa la pérdida', () => {
    expect(legacyFlagsToCuando('RUT', { requiredAtIntake: false })).toEqual({
      cuando: 'SOLICITUD_OBLIGATORIO',
      lossy: true,
    });
    expect(
      legacyFlagsToCuando('RUT', {
        requiredAtIntake: false,
        supportDocument: true,
      }),
    ).toEqual({ cuando: 'SOLICITUD_OPCIONAL', lossy: false });
  });

  it('es idempotente: el valor mapeado se respeta en una segunda pasada', () => {
    const fixtures: Fixture[] = [
      { code: 'A', attributes: {} },
      {
        code: 'B',
        attributes: { requiredAtIntake: false, supportDocument: true },
      },
      {
        code: 'C',
        attributes: { requiredAtIntake: false, visibleInQuote: true },
      },
      {
        code: 'D',
        attributes: { supportDocument: true, visibleInQuote: true },
      },
      { code: 'COTIZACION', attributes: { requiredAtIntake: false } },
      { code: 'RUT', attributes: { requiredAtIntake: false } },
    ];
    const migrated = fixtures.map((p) => ({
      code: p.code,
      attributes: {
        ...p.attributes,
        cuando: legacyFlagsToCuando(p.code, p.attributes).cuando,
      },
    }));
    for (const p of migrated) {
      expect(effectiveCuando(p.code, p.attributes)).toBe(p.attributes.cuando);
    }
    const once = deriveDocumentCatalogs(sources({ clientDocument: migrated }));
    const twice = deriveDocumentCatalogs(
      sources({ clientDocument: once.requiredDocument }),
    );
    expect(twice).toEqual(once);
  });
});

describe('WasteRequestCatalogsService.forOrganization', () => {
  function type(
    id: string,
    code: string,
    fileAttributes: string[] = [],
  ): ParameterType {
    return {
      id,
      code,
      name: code,
      description: null,
      organizationId: null,
      isSystem: true,
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      attributeDefinitions: fileAttributes.map((name, index) => ({
        id: `${id}-${name}`,
        parameterTypeId: id,
        name,
        label: name,
        type: 'FILE',
        required: false,
        displayOrder: index,
        options: null,
      })),
    };
  }

  function build(types: ParameterType[], parameters: Parameter[]) {
    const findAllByTypeIds = jest
      .fn<Promise<Parameter[]>, [string, string[]]>()
      .mockResolvedValue(parameters);
    const service = new WasteRequestCatalogsService(
      {
        findAll: jest.fn().mockResolvedValue(types),
      } as unknown as ParameterTypesService,
      { findAllByTypeIds } as unknown as ParametersService,
      { get: () => 'http://api' } as unknown as ConfigService,
      {
        tipoResiduo: { findMany: jest.fn().mockResolvedValue([]) },
      } as unknown as PrismaService,
    );
    return { service, findAllByTypeIds };
  }

  it('deriva las 6 claves desde A, B y los tipos legacy vivos, excluye inactivos y reescribe url', async () => {
    const types = [
      type('t-doc', 'TIPO_DOCUMENTO'),
      type('t-a', 'DOCUMENTO_REQUERIDO'),
      type('t-b', 'DOCUMENTO_ENTREGABLE', ['url']),
      type('t-sign', 'DOCUMENTO_PARA_FIRMA'),
      type('t-other', 'MOTIVO_RECHAZO'),
    ];
    const parameters = [
      param('NIT', {}, { parameterTypeId: 't-doc' }),
      param(
        'RUT',
        { cuando: 'SOLICITUD_OBLIGATORIO' },
        { parameterTypeId: 't-a' },
      ),
      param(
        'CONTRATO',
        { cuando: 'COTIZACION_OBLIGATORIO', maxFiles: 2 },
        { parameterTypeId: 't-a' },
      ),
      param(
        'VIEJO',
        { cuando: 'INTERNO' },
        { parameterTypeId: 't-a', active: false },
      ),
      param(
        'FORMATO',
        { dondeSeVe: 'FORMULARIO', url: 'form.docx' },
        { parameterTypeId: 't-b', id: 'p-form' },
      ),
      param('FIRMA', { maxFiles: 3 }, { parameterTypeId: 't-sign' }),
    ];
    const { service, findAllByTypeIds } = build(types, parameters);

    const catalogs = await service.forOrganization('org-1');

    expect(findAllByTypeIds).toHaveBeenCalledWith(
      'org-1',
      expect.arrayContaining(['t-doc', 't-a', 't-b', 't-sign']),
    );
    expect(findAllByTypeIds.mock.calls[0][1]).not.toContain('t-other');
    expect(codes(catalogs.documentType)).toEqual(['NIT']);
    expect(codes(catalogs.requiredDocument)).toEqual(['RUT']);
    expect(codes(catalogs.requiredQuoteDocument)).toEqual(['CONTRATO']);
    expect(codes(catalogs.signableDocument)).toEqual(['FIRMA']);
    expect(codes(catalogs.formTemplate)).toEqual(['FORMATO']);
    expect(catalogs.formTemplate[0].attributes).toMatchObject({
      url: 'http://api/api/public/form-templates/p-form/download',
      dondeSeVe: 'FORMULARIO',
    });
    expect(typeof catalogs.formTemplate[0].attributes.urlMimeType).toBe(
      'string',
    );
    expect(service.requiredQuoteDocumentCodes(catalogs)).toEqual(['CONTRATO']);
    expect(service.quoteDocumentMaxFiles(catalogs, 'CONTRATO')).toBe(2);
    expect(service.signableDocumentMaxFiles(catalogs, 'FIRMA')).toBe(3);
    expect(catalogs.wasteType).toEqual([]);
  });
});
