import type { WasteRequestChannel, WasteRequestStatus } from '@prisma/client';

export interface WasteRequest {
  id: string;
  organizationId: string;
  folio: string;
  channel: WasteRequestChannel;
  status: WasteRequestStatus;
  requesterDocumentTypeId: string;
  requesterDocumentNumber: string;
  requesterName: string;
  requesterEmail: string;
  requesterPhone: string;
  isPublicUtility: boolean;
  nuapCode: string | null;
  wasteTypeId: string;
  approximateQuantity: number;
  measurementUnitId: string;
  requiresTransport: boolean;
  vehicleTypeId: string | null;
  pickupAddress: string | null;
  pickupFrequencyId: string | null;
  observations: string | null;
  dataProcessingAccepted: boolean;
  creditStudyAuthorized: boolean;
  clientId: string | null;
  carteraHasOverdue: boolean | null;
  carteraCheckedAt: Date | null;
  submittedAt: Date;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
