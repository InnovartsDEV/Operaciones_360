export interface Role {
  // Built-in roles (admin/member) are code-defined, have no DB row —
  // id/organizationId stay null and isCustom is false for those.
  id: string | null;
  organizationId: string | null;
  name: string;
  isCustom: boolean;
  permission: Record<string, string[]> | null;
}
