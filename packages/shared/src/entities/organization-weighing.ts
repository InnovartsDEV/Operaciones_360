export type OrganizationWeighingSettings = {
    enabled: boolean;
};

const METADATA_FEATURES_KEY = 'features';
const WEIGHING_FEATURE_KEY = 'weighing';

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

function featuresOf(metadata: OrganizationMetadata): Record<string, unknown> {
    const features = metadata[METADATA_FEATURES_KEY];
    return features && typeof features === 'object' && !Array.isArray(features)
        ? (features as Record<string, unknown>)
        : {};
}

export function parseWeighingSettings(metadata: string | null | undefined): OrganizationWeighingSettings {
    return { enabled: featuresOf(parseMetadata(metadata))[WEIGHING_FEATURE_KEY] === true };
}

export function serializeWeighingSettings(
    currentMetadata: string | null | undefined,
    settings: OrganizationWeighingSettings,
): string {
    const parsed = parseMetadata(currentMetadata);
    parsed[METADATA_FEATURES_KEY] = { ...featuresOf(parsed), [WEIGHING_FEATURE_KEY]: settings.enabled };
    return JSON.stringify(parsed);
}
