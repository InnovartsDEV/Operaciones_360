export type Organization = {
    id: string;
    name: string;
    slug: string;
    nit?: string | null;
    logo?: string | null;
    metadata?: string | null;
    createdAt: Date;
};

export type OrganizationPage = {
    items: Organization[];
    total: number;
};
