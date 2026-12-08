export interface Scale {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  maxCapacity: number | null;
  active: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
