export type Role = {
    id: string | null;
    organizationId: string | null;
    name: string;
    isCustom: boolean;
    active: boolean;
    permission: Record<string, string[]> | null;
};
