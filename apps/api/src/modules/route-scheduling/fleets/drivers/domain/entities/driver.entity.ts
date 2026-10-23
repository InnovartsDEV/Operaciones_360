export interface DriverCrewMember {
  id: string;
  driverId: string | null;
  name: string;
  documentNumber: string;
  role: string | null;
  email: string | null;
}

export interface Driver {
  id: string;
  organizationId: string;
  clientId: string | null;
  name: string;
  email: string | null;
  phone: string | null;
  typeDocument: string;
  numberDocument: string;
  isActive: boolean;
  companyId: string | null;
  userId: string | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  crewMembers: DriverCrewMember[];
}
