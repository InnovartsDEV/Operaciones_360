import type {
  WasteRequestChannel,
  WasteRequestPaymentTerms,
  WasteRequestStatus,
} from '@prisma/client';

export interface WasteRequest {
  id: string;
  organizationId: string;
  folio: string;
  channel: WasteRequestChannel;
  status: WasteRequestStatus;
  requesterDocumentTypeId: string;
  requesterDocumentNumber: string;
  requesterRut: string | null;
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
  paymentTerms: WasteRequestPaymentTerms;
  creditStudyAuthorized: boolean;
  clientId: string | null;
  tariffId: string | null;
  tariffValue: number | null;
  carteraHasOverdue: boolean | null;
  carteraCheckedAt: Date | null;
  statusReason: string | null;
  statusChangedAt: Date | null;
  statusChangedBy: string | null;
  submittedAt: Date;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
