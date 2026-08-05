export interface Client {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  creditStatus: string;
  active: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
