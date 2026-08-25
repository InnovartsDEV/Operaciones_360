export interface Driver {
  id: string;
  organizationId: string;
  name: string;
  email: string;
  phone: string | null;
  typeDocument: string;
  numberDocument: string;
  isActive: boolean;
  companyId: string | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
