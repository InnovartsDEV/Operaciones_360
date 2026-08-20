import { z } from 'zod';

export type SidebarItemNode = { kind: 'item'; key: string };
export type SidebarFolderNode = {
    kind: 'folder';
    id: string;
    label: string;
    children: SidebarNode[];
};
export type SidebarNode = SidebarItemNode | SidebarFolderNode;
export type SidebarLayout = { nodes: SidebarNode[] };

const sidebarItemNodeSchema = z.object({
    kind: z.literal('item'),
    key: z.string().min(1).max(200),
});

const sidebarFolderNodeSchema: z.ZodType<SidebarFolderNode> = z.lazy(() =>
    z.object({
        kind: z.literal('folder'),
        id: z.string().min(1).max(100),
        label: z.string().min(1).max(60),
        children: z.array(sidebarNodeSchema).max(200),
    }),
);

export const sidebarNodeSchema: z.ZodType<SidebarNode> = z.lazy(() =>
    z.union([sidebarItemNodeSchema, sidebarFolderNodeSchema]),
);

export const sidebarLayoutSchema = z.object({
    nodes: z.array(sidebarNodeSchema).max(200),
});

export const updateUserPreferencesSchema = z.object({
    sidebarLayout: sidebarLayoutSchema.nullable(),
});
export type UpdateUserPreferencesInput = z.infer<typeof updateUserPreferencesSchema>;

export type UserPreferences = {
    sidebarLayout: SidebarLayout | null;
};

export function parseSidebarLayout(value: unknown): SidebarLayout | null {
    const result = sidebarLayoutSchema.safeParse(value);
    return result.success ? result.data : null;
}
