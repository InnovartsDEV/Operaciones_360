export type OrganizationBranding = {
    logoUrl: string | null;
    primaryColor: string;
    secondaryColor: string;
};

export type OrganizationBrandingInput = {
    logoUrl?: string | null;
    primaryColor?: string;
    secondaryColor?: string;
};

export type OrganizationBrandingRow = OrganizationBranding;

export const DEFAULT_BRANDING: OrganizationBranding = {
    logoUrl: null,
    primaryColor: '',
    secondaryColor: '',
};

const METADATA_THEME_KEY = 'theme';

type MutableOrganizationMetadata = {
    theme?: Partial<OrganizationBranding> & Record<string, unknown>;
} & Record<string, unknown>;

export function parseBranding(metadata: string | null | undefined): OrganizationBranding {
    if (!metadata) return { ...DEFAULT_BRANDING };
    try {
        const parsed = JSON.parse(metadata) as MutableOrganizationMetadata;
        const theme = parsed?.theme ?? {};
        return {
            logoUrl: theme.logoUrl ?? null,
            primaryColor: typeof theme.primaryColor === 'string' ? theme.primaryColor : '',
            secondaryColor: typeof theme.secondaryColor === 'string' ? theme.secondaryColor : '',
        };
    } catch {
        return { ...DEFAULT_BRANDING };
    }
}

export function serializeBranding(
    currentMetadata: string | null | undefined,
    branding: OrganizationBrandingInput,
): string {
    let parsed: MutableOrganizationMetadata = {};
    if (currentMetadata) {
        try {
            parsed = JSON.parse(currentMetadata) as MutableOrganizationMetadata;
        } catch {
            parsed = {};
        }
    }
    const nextTheme: Record<string, unknown> = { ...(parsed.theme ?? {}) };
    if (branding.logoUrl !== undefined) nextTheme.logoUrl = branding.logoUrl ?? null;
    if (branding.primaryColor !== undefined) nextTheme.primaryColor = branding.primaryColor ?? '';
    if (branding.secondaryColor !== undefined) nextTheme.secondaryColor = branding.secondaryColor ?? '';
    parsed.theme = nextTheme;
    return JSON.stringify(parsed);
}