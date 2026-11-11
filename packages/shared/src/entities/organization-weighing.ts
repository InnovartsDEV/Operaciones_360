export type ScaleAgentSettings = {
    url: string | null;
    request: string | null;
    aesKey: string | null;
    aesIv: string | null;
};

export type OrganizationWeighingSettings = {
    enabled: boolean;
    scaleAgent: ScaleAgentSettings;
};

const METADATA_FEATURES_KEY = 'features';
const WEIGHING_FEATURE_KEY = 'weighing';
const SCALE_AGENT_KEY = 'scaleAgent';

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
    return {
        enabled: objectAt(parsed, METADATA_FEATURES_KEY)[WEIGHING_FEATURE_KEY] === true,
        scaleAgent: {
            url: optionalText(agent.url),
            request: optionalText(agent.request),
            aesKey: optionalText(agent.aesKey),
            aesIv: optionalText(agent.aesIv),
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
    return JSON.stringify(parsed);
}
