export type ScaleAgentSettings = {
    url: string | null;
    request: string | null;
    aesKey: string | null;
    aesIv: string | null;
};

export type TicketHeaderSettings = {
    legalName: string | null;
    taxId: string | null;
    facilityName: string | null;
    address: string | null;
    phone: string | null;
};

export type ScaleReaderMode = 'agent' | 'serial';

export type ScaleSerialParity = 'none' | 'even' | 'odd';

export type ScaleSerialSettings = {
    baudRate: number;
    dataBits: 7 | 8;
    stopBits: 1 | 2;
    parity: ScaleSerialParity;
    command: string | null;
    stableReadings: number;
};

export const SCALE_READER_MODE_LABEL: Record<ScaleReaderMode, string> = {
    agent: 'Agente',
    serial: 'Puerto serie (directo)',
};

export const SCALE_SERIAL_PARITY_LABEL: Record<ScaleSerialParity, string> = {
    none: 'Ninguna',
    even: 'Par',
    odd: 'Impar',
};

export const DEFAULT_SCALE_SERIAL_SETTINGS: ScaleSerialSettings = {
    baudRate: 9600,
    dataBits: 8,
    stopBits: 1,
    parity: 'none',
    command: null,
    stableReadings: 3,
};

export type OrganizationWeighingSettings = {
    enabled: boolean;
    scaleReader: ScaleReaderMode;
    scaleAgent: ScaleAgentSettings;
    scaleSerial: ScaleSerialSettings;
    ticketHeader: TicketHeaderSettings;
};

export const EMPTY_TICKET_HEADER: TicketHeaderSettings = {
    legalName: null,
    taxId: null,
    facilityName: null,
    address: null,
    phone: null,
};

const METADATA_FEATURES_KEY = 'features';
const WEIGHING_FEATURE_KEY = 'weighing';
const SCALE_AGENT_KEY = 'scaleAgent';
const TICKET_HEADER_KEY = 'ticketHeader';
const SCALE_READER_KEY = 'scaleReader';
const SCALE_SERIAL_KEY = 'scaleSerial';

type OrganizationMetadata = Record<string, unknown>;

function parseMetadata(metadata: string | null | undefined): OrganizationMetadata {
    if (!metadata) return {};
    try {
        const parsed: unknown = JSON.parse(metadata);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as OrganizationMetadata) : {};
    } catch {
        return {};
    }
}

function objectAt(source: OrganizationMetadata, key: string): Record<string, unknown> {
    const value = source[key];
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function optionalText(value: unknown): string | null {
    return typeof value === 'string' && value.trim() ? value : null;
}

function integerIn(value: unknown, min: number, max: number, fallback: number): number {
    return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

function parseSerialSettings(source: Record<string, unknown>): ScaleSerialSettings {
    const defaults = DEFAULT_SCALE_SERIAL_SETTINGS;
    return {
        baudRate: integerIn(source.baudRate, 300, 921600, defaults.baudRate),
        dataBits: source.dataBits === 7 ? 7 : 8,
        stopBits: source.stopBits === 2 ? 2 : 1,
        parity: source.parity === 'even' || source.parity === 'odd' ? source.parity : 'none',
        command: optionalText(source.command),
        stableReadings: integerIn(source.stableReadings, 1, 20, defaults.stableReadings),
    };
}

export function parseWeighingSettings(metadata: string | null | undefined): OrganizationWeighingSettings {
    const parsed = parseMetadata(metadata);
    const agent = objectAt(parsed, SCALE_AGENT_KEY);
    const header = objectAt(parsed, TICKET_HEADER_KEY);
    return {
        enabled: objectAt(parsed, METADATA_FEATURES_KEY)[WEIGHING_FEATURE_KEY] === true,
        scaleReader: parsed[SCALE_READER_KEY] === 'serial' ? 'serial' : 'agent',
        scaleAgent: {
            url: optionalText(agent.url),
            request: optionalText(agent.request),
            aesKey: optionalText(agent.aesKey),
            aesIv: optionalText(agent.aesIv),
        },
        scaleSerial: parseSerialSettings(objectAt(parsed, SCALE_SERIAL_KEY)),
        ticketHeader: {
            legalName: optionalText(header.legalName),
            taxId: optionalText(header.taxId),
            facilityName: optionalText(header.facilityName),
            address: optionalText(header.address),
            phone: optionalText(header.phone),
        },
    };
}

export function serializeWeighingSettings(
    currentMetadata: string | null | undefined,
    settings: OrganizationWeighingSettings,
): string {
    const parsed = parseMetadata(currentMetadata);
    parsed[METADATA_FEATURES_KEY] = { ...objectAt(parsed, METADATA_FEATURES_KEY), [WEIGHING_FEATURE_KEY]: settings.enabled };
    parsed[SCALE_READER_KEY] = settings.scaleReader;
    parsed[SCALE_AGENT_KEY] = {
        url: settings.scaleAgent.url,
        request: settings.scaleAgent.request,
        aesKey: settings.scaleAgent.aesKey,
        aesIv: settings.scaleAgent.aesIv,
    };
    parsed[SCALE_SERIAL_KEY] = { ...settings.scaleSerial };
    parsed[TICKET_HEADER_KEY] = { ...settings.ticketHeader };
    return JSON.stringify(parsed);
}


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
