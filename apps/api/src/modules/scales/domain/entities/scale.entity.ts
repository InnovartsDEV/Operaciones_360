export interface Scale {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  maxCapacity: number | null;
  disposalSiteId: string;
  active: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
