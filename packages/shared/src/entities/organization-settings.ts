import { z } from 'zod';
import { DEPARTURE_CHECKLIST_LABELS, DEPARTURE_CHECKLIST_KEYS } from '../const/vehicle-documents';

export const ORGANIZATION_SETTING_SECTIONS = ['SEQUENCES', 'TICKET', 'DRIVER_APP'] as const;
export type OrganizationSettingSection = (typeof ORGANIZATION_SETTING_SECTIONS)[number];

export const ORGANIZATION_SETTING_UPDATE_ACTIONS = {
    SEQUENCES: 'updateSequences',
    TICKET: 'updateTicket',
    DRIVER_APP: 'updateDriverApp',
} as const satisfies Record<OrganizationSettingSection, string>;

export const SEQUENCE_KEYS = ['orderFolio', 'serviceNumber', 'proposalFolio', 'weighingTicket'] as const;
export type SequenceKey = (typeof SEQUENCE_KEYS)[number];

export const SEQUENCE_NAMES: Record<SequenceKey, string> = {
    orderFolio: 'Folio de solicitudes',
    serviceNumber: 'Número de servicio',
    proposalFolio: 'Folio de propuestas',
    weighingTicket: 'Tiquete de báscula',
};

export const SEQUENCE_PREFIX_PATTERN = /^[A-Z0-9]{0,10}$/;

export type SequenceFormat = {
    prefix: string;
    digits: number;
    includeYear: boolean;
    resetYearly: boolean;
    startAt: number;
};

export const DEFAULT_SEQUENCES_SETTINGS = {
    orderFolio: { prefix: 'SOL', digits: 5, includeYear: false, resetYearly: false, startAt: 1 },
    serviceNumber: { prefix: 'SRV', digits: 6, includeYear: false, resetYearly: false, startAt: 1 },
    proposalFolio: { prefix: 'PRG', digits: 6, includeYear: false, resetYearly: false, startAt: 1 },
    weighingTicket: { prefix: '', digits: 1, includeYear: false, resetYearly: false, startAt: 1 },
} as const satisfies Record<SequenceKey, SequenceFormat>;

function createSequenceFormatSchema(defaults: SequenceFormat, minDigits = 3) {
    return z
        .object({
            prefix: z
                .string()
                .trim()
                .toUpperCase()
                .regex(SEQUENCE_PREFIX_PATTERN, 'El prefijo solo admite hasta 10 letras mayúsculas o números.')
                .default(defaults.prefix),
            digits: z
                .number()
                .int('Los dígitos deben ser un número entero.')
                .min(minDigits, `Mínimo ${minDigits} dígitos.`)
                .max(10, 'Máximo 10 dígitos.')
                .default(defaults.digits),
            includeYear: z.boolean().default(defaults.includeYear),
            resetYearly: z.boolean().default(defaults.resetYearly),
            startAt: z
                .number()
                .int('El número inicial debe ser un entero.')
                .min(1, 'El número inicial debe ser mayor o igual a 1.')
                .default(defaults.startAt),
        })
        .superRefine((value, ctx) => {
            if (value.resetYearly && !value.includeYear) {
                ctx.addIssue({
                    code: 'custom',
                    path: ['resetYearly'],
                    message: 'El reinicio anual requiere incluir el año.',
                });
            }
        });
}

const weighingTicketFormatSchema = createSequenceFormatSchema(DEFAULT_SEQUENCES_SETTINGS.weighingTicket, 1).superRefine(
    (value, ctx) => {
        if (value.includeYear) {
            ctx.addIssue({
                code: 'custom',
                path: ['includeYear'],
                message: 'El tiquete no admite año.',
            });
        }
        if (value.resetYearly) {
            ctx.addIssue({
                code: 'custom',
                path: ['resetYearly'],
                message: 'El tiquete no admite reinicio anual.',
            });
        }
    },
);

export const sequencesSettingsSchema = z.object({
    orderFolio: createSequenceFormatSchema(DEFAULT_SEQUENCES_SETTINGS.orderFolio).default(DEFAULT_SEQUENCES_SETTINGS.orderFolio),
    serviceNumber: createSequenceFormatSchema(DEFAULT_SEQUENCES_SETTINGS.serviceNumber).default(
        DEFAULT_SEQUENCES_SETTINGS.serviceNumber,
    ),
    proposalFolio: createSequenceFormatSchema(DEFAULT_SEQUENCES_SETTINGS.proposalFolio).default(
        DEFAULT_SEQUENCES_SETTINGS.proposalFolio,
    ),
    weighingTicket: weighingTicketFormatSchema.default(DEFAULT_SEQUENCES_SETTINGS.weighingTicket),
});
export type SequencesSettings = z.infer<typeof sequencesSettingsSchema>;

export const LEGACY_SEQUENCES_SETTINGS: SequencesSettings = {
    orderFolio: { ...DEFAULT_SEQUENCES_SETTINGS.orderFolio, prefix: 'PAB' },
    serviceNumber: { ...DEFAULT_SEQUENCES_SETTINGS.serviceNumber },
    proposalFolio: { ...DEFAULT_SEQUENCES_SETTINGS.proposalFolio },
    weighingTicket: { ...DEFAULT_SEQUENCES_SETTINGS.weighingTicket },
};

export const TICKET_FIELD_KEYS = [
    'client',
    'nit',
    'generator',
    'plate',
    'weights',
    'netWeightMethod',
    'allocation',
    'vehicleType',
    'capacity',
    'driver',
    'product',
    'entryType',
    'origin',
    'destination',
    'note',
] as const;
export type TicketFieldKey = (typeof TICKET_FIELD_KEYS)[number];

export const DEFAULT_TICKET_FIELDS = Object.fromEntries(TICKET_FIELD_KEYS.map((key) => [key, true])) as Record<
    TicketFieldKey,
    boolean
>;

const ticketHeaderText = z
    .string()
    .trim()
    .max(200)
    .nullable()
    .default(null)
    .transform((value) => (value ? value : null));

const ticketHeaderSectionSchema = z
    .object({
        legalName: ticketHeaderText,
        taxId: ticketHeaderText,
        facilityName: ticketHeaderText,
        address: ticketHeaderText,
        phone: ticketHeaderText,
    })
    .default({
        legalName: null,
        taxId: null,
        facilityName: null,
        address: null,
        phone: null,
    });

export const ticketFieldsSchema = z
    .object({
        client: z.boolean().default(true),
        nit: z.boolean().default(true),
        generator: z.boolean().default(true),
        plate: z.boolean().default(true),
        weights: z.boolean().default(true),
        netWeightMethod: z.boolean().default(true),
        allocation: z.boolean().default(true),
        vehicleType: z.boolean().default(true),
        capacity: z.boolean().default(true),
        driver: z.boolean().default(true),
        product: z.boolean().default(true),
        entryType: z.boolean().default(true),
        origin: z.boolean().default(true),
        destination: z.boolean().default(true),
        note: z.boolean().default(true),
    })
    .default(DEFAULT_TICKET_FIELDS);
export type TicketFieldsSettings = z.infer<typeof ticketFieldsSchema>;
export type TicketHeaderSettings = z.infer<typeof ticketHeaderSectionSchema>;

export const EMPTY_TICKET_HEADER: TicketHeaderSettings = {
    legalName: null,
    taxId: null,
    facilityName: null,
    address: null,
    phone: null,
};

export type ResolvedTicketHeader = {
    titleLines: string[];
    detailLines: string[];
};

export function resolveTicketHeader(
    header: TicketHeaderSettings,
    organization: { name: string; nit: string | null },
): ResolvedTicketHeader {
    const taxId = header.taxId ?? (organization.nit ? `NIT ${organization.nit}` : null);
    const present = (line: string | null): line is string => !!line;
    return {
        titleLines: [header.legalName ?? organization.name, taxId, header.facilityName].filter(present),
        detailLines: [header.address, header.phone].filter(present),
    };
}

export const ticketTextsSchema = z
    .object({
        qrCaption: z
            .string()
            .trim()
            .max(200)
            .default('Escanee para ver su servicio en el portal de clientes'),
        footerNote: z.string().trim().max(300).nullable().default(null),
        stageEntry: z.string().trim().max(100).default('Pesaje de entrada'),
        stageExit: z.string().trim().max(100).default('Pesaje completo'),
    });
export type TicketTextsSettings = z.infer<typeof ticketTextsSchema>;

export const ticketSettingsSchema = z.object({
    header: ticketHeaderSectionSchema,
    fields: ticketFieldsSchema,
    texts: ticketTextsSchema.default({
        qrCaption: 'Escanee para ver su servicio en el portal de clientes',
        footerNote: null,
        stageEntry: 'Pesaje de entrada',
        stageExit: 'Pesaje completo',
    }),
});
export type TicketSettings = z.infer<typeof ticketSettingsSchema>;

export const DEFAULT_TICKET_SETTINGS: TicketSettings = {
    header: {
        legalName: null,
        taxId: null,
        facilityName: null,
        address: null,
        phone: null,
    },
    fields: { ...DEFAULT_TICKET_FIELDS },
    texts: {
        qrCaption: 'Escanee para ver su servicio en el portal de clientes',
        footerNote: null,
        stageEntry: 'Pesaje de entrada',
        stageExit: 'Pesaje completo',
    },
};

export const DRIVER_APP_REQUIREMENT_MODES = ['hidden', 'optional', 'required'] as const;
export type DriverAppRequirementMode = (typeof DRIVER_APP_REQUIREMENT_MODES)[number];

export const DRIVER_APP_PROOF_NAME_MODES = ['optional', 'required'] as const;
export type DriverAppProofNameMode = (typeof DRIVER_APP_PROOF_NAME_MODES)[number];

export const driverAppRequirementModeSchema = z.enum(DRIVER_APP_REQUIREMENT_MODES);

export const driverAppDocumentSchema = z.object({
    mode: driverAppRequirementModeSchema.default('optional'),
    label: z.string().trim().min(1, 'El nombre del documento es obligatorio.').max(40).default('Documento de soporte'),
});
export const driverAppPhotosSchema = z.object({
    min: z.number().int('El mínimo de fotos debe ser un entero.').min(0, 'Mínimo 0 fotos.').max(5, 'Máximo 5 fotos.').default(1),
});
export const driverAppProofOfDeliverySchema = z.object({
    enabled: z.boolean().default(true),
    name: z.enum(DRIVER_APP_PROOF_NAME_MODES).default('required'),
    document: driverAppRequirementModeSchema.default('optional'),
    signature: driverAppRequirementModeSchema.default('optional'),
});
export const driverAppChecklistItemSchema = z.object({
    key: z
        .string()
        .trim()
        .regex(/^[a-zA-Z0-9_]{1,30}$/, 'La clave solo admite letras, números y guion bajo (máximo 30).'),
    label: z.string().trim().min(1, 'La etiqueta es obligatoria.').max(60),
});
export const driverAppChecklistSchema = z
    .array(driverAppChecklistItemSchema)
    .min(1, 'Agrega al menos un punto de la lista de salida.')
    .max(10, 'Puedes agregar como máximo 10 puntos.')
    .superRefine((items, ctx) => {
        const seen = new Set<string>();
        items.forEach((item, index) => {
            if (seen.has(item.key)) {
                ctx.addIssue({
                    code: 'custom',
                    path: [index, 'key'],
                    message: `La clave "${item.key}" está repetida.`,
                });
            }
            seen.add(item.key);
        });
    });
export type DriverAppChecklistItem = z.infer<typeof driverAppChecklistItemSchema>;

export const DEFAULT_DRIVER_APP_CHECKLIST: DriverAppChecklistItem[] = DEPARTURE_CHECKLIST_KEYS.map((key) => ({
    key,
    label: DEPARTURE_CHECKLIST_LABELS[key],
}));

export const DEFAULT_DRIVER_APP_SETTINGS = {
    document: { mode: 'optional', label: 'Documento de soporte' },
    items: 'optional',
    photos: { min: 1 },
    proofOfDelivery: {
        enabled: true,
        name: 'required',
        document: 'optional',
        signature: 'optional',
    },
    checklist: DEFAULT_DRIVER_APP_CHECKLIST,
} as const satisfies DriverAppSettingsInput;

type DriverAppSettingsInput = {
    document: { mode: DriverAppRequirementMode; label: string };
    items: DriverAppRequirementMode;
    photos: { min: number };
    proofOfDelivery: {
        enabled: boolean;
        name: DriverAppProofNameMode;
        document: DriverAppRequirementMode;
        signature: DriverAppRequirementMode;
    };
    checklist: DriverAppChecklistItem[];
};

export const driverAppSettingsSchema = z.object({
    document: driverAppDocumentSchema.default(DEFAULT_DRIVER_APP_SETTINGS.document),
    items: driverAppRequirementModeSchema.default(DEFAULT_DRIVER_APP_SETTINGS.items),
    photos: driverAppPhotosSchema.default(DEFAULT_DRIVER_APP_SETTINGS.photos),
    proofOfDelivery: driverAppProofOfDeliverySchema.default(DEFAULT_DRIVER_APP_SETTINGS.proofOfDelivery),
    checklist: driverAppChecklistSchema.default(DEFAULT_DRIVER_APP_SETTINGS.checklist),
});
export type DriverAppSettings = z.infer<typeof driverAppSettingsSchema>;

export const LEGACY_DRIVER_APP_SETTINGS: DriverAppSettings = {
    document: { mode: 'required', label: 'Número de manifiesto' },
    items: 'required',
    photos: { min: 1 },
    proofOfDelivery: {
        enabled: false,
        name: 'required',
        document: 'optional',
        signature: 'optional',
    },
    checklist: DEFAULT_DRIVER_APP_CHECKLIST.map((item) => ({ ...item })),
};

export type OrganizationSettingsBySection = {
    SEQUENCES: SequencesSettings;
    TICKET: TicketSettings;
    DRIVER_APP: DriverAppSettings;
};

export const DEFAULT_ORGANIZATION_SETTINGS: OrganizationSettingsBySection = {
    SEQUENCES: DEFAULT_SEQUENCES_SETTINGS,
    TICKET: DEFAULT_TICKET_SETTINGS,
    DRIVER_APP: DEFAULT_DRIVER_APP_SETTINGS as DriverAppSettings,
};

export const LEGACY_ORGANIZATION_SETTINGS: OrganizationSettingsBySection = {
    SEQUENCES: LEGACY_SEQUENCES_SETTINGS,
    TICKET: DEFAULT_TICKET_SETTINGS,
    DRIVER_APP: LEGACY_DRIVER_APP_SETTINGS,
};

export const ORGANIZATION_SETTING_SCHEMAS: {
    [K in OrganizationSettingSection]: z.ZodType<OrganizationSettingsBySection[K]>;
} = {
    SEQUENCES: sequencesSettingsSchema,
    TICKET: ticketSettingsSchema,
    DRIVER_APP: driverAppSettingsSchema,
};

export function isOrganizationSettingSection(value: unknown): value is OrganizationSettingSection {
    return typeof value === 'string' && (ORGANIZATION_SETTING_SECTIONS as readonly string[]).includes(value);
}

export function parseOrganizationSettingSectionParam(value: string): OrganizationSettingSection | null {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'sequences') return 'SEQUENCES';
    if (normalized === 'ticket') return 'TICKET';
    if (normalized === 'driver-app') return 'DRIVER_APP';
    return null;
}

function parseJson(value: unknown): unknown {
    if (typeof value !== 'string') return value;
    try {
        return JSON.parse(value) as unknown;
    } catch {
        return null;
    }
}

function parseWithSchema<T>(schema: z.ZodType<T>, value: unknown, fallback: T): T {
    const parsed = schema.safeParse(parseJson(value));
    return parsed.success ? parsed.data : fallback;
}

export function parseOrganizationSettings<K extends OrganizationSettingSection>(
    section: K,
    json: unknown,
): OrganizationSettingsBySection[K] {
    if (section === 'SEQUENCES') {
        const source = parseJson(json);
        const record = source && typeof source === 'object' && !Array.isArray(source) ? (source as Record<string, unknown>) : {};
        const parsed = sequencesSettingsSchema.safeParse(record);
        if (parsed.success) return parsed.data as OrganizationSettingsBySection[K];
        const sanitized: Partial<SequencesSettings> = {};
        for (const key of SEQUENCE_KEYS) {
            const schema =
                key === 'weighingTicket'
                    ? weighingTicketFormatSchema
                    : createSequenceFormatSchema(DEFAULT_SEQUENCES_SETTINGS[key]);
            const result = schema.safeParse(record[key]);
            sanitized[key] = (result.success ? result.data : DEFAULT_SEQUENCES_SETTINGS[key]) as never;
        }
        return sanitized as OrganizationSettingsBySection[K];
    }
    if (section === 'TICKET') {
        return parseWithSchema(ticketSettingsSchema, json, DEFAULT_TICKET_SETTINGS) as OrganizationSettingsBySection[K];
    }
    return parseWithSchema(driverAppSettingsSchema, json, DEFAULT_DRIVER_APP_SETTINGS as DriverAppSettings) as OrganizationSettingsBySection[K];
}
