export interface Area {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  description: string | null;
  parentId: string | null;
  active: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
