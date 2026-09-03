export interface DriverCrewMember {
  id: string;
  organizationId: string;
  driverId: string | null;
  name: string;
  documentNumber: string;
  role: string | null;
  createdAt: Date;
  updatedAt: Date;
}
