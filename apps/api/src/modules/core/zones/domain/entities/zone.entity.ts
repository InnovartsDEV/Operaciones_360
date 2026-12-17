export interface Zone {
  id: string;
  organizationId: string;
  name: string;
  parentId: string | null;
  active: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
