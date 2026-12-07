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

export type OrganizationWeighingSettings = {
    enabled: boolean;
    scaleAgent: ScaleAgentSettings;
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

export function parseWeighingSettings(metadata: string | null | undefined): OrganizationWeighingSettings {
    const parsed = parseMetadata(metadata);
    const agent = objectAt(parsed, SCALE_AGENT_KEY);
    const header = objectAt(parsed, TICKET_HEADER_KEY);
    return {
        enabled: objectAt(parsed, METADATA_FEATURES_KEY)[WEIGHING_FEATURE_KEY] === true,
        scaleAgent: {
            url: optionalText(agent.url),
            request: optionalText(agent.request),
            aesKey: optionalText(agent.aesKey),
            aesIv: optionalText(agent.aesIv),
        },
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
    parsed[SCALE_AGENT_KEY] = {
        url: settings.scaleAgent.url,
        request: settings.scaleAgent.request,
        aesKey: settings.scaleAgent.aesKey,
        aesIv: settings.scaleAgent.aesIv,
    };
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
