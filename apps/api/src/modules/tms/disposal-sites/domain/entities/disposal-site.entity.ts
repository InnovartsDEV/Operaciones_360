export interface DisposalSite {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  address: string | null;
  schedule: string | null;
  capacity: number | null;
  lat: number | null;
  lng: number | null;
  active: boolean;
  requiresUnloadConfirmation: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
