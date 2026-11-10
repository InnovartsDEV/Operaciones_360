import type { WeekdayCode } from "../schemas/fixed-route";
import type {
  DeliveryProposalKind,
  DeliveryProposalStatus,
} from "../schemas/delivery-proposal";

export type DeliveryProposalTripWaste = {
  wasteTypeId: string;
  wasteTypeName: string;
  quantity: number | null;
  measurementUnitId: string | null;
  measurementUnitName: string | null;
};

export type DeliveryProposalTrip = {
  id: string;
  position: number;
  vehicleId: string;
  vehiclePlate: string;
  driverId: string | null;
  driverName: string | null;
  date: string | null;
  time: string | null;
  proposedVehicleId: string;
  proposedVehiclePlate: string;
  proposedDriverId: string | null;
  proposedDriverName: string | null;
  proposedDate: string | null;
  proposedTime: string | null;
  windowEndDate: string | null;
  windowEndTime: string | null;
  proposedWindowEndDate: string | null;
  proposedWindowEndTime: string | null;
  scheduledServiceId: string | null;
  deliveryWindowId: string | null;
  wastes: DeliveryProposalTripWaste[];
};

export type DeliveryProposalCurrent = {
  vehiclePlate: string | null;
  driverName: string | null;
  date: string | null;
  time: string | null;
  endTime: string | null;
  weekdays: WeekdayCode[];
  startDate: string | null;
  endDate: string | null;
  status: string | null;
};

export type DeliveryProposal = {
  id: string;
  folio: string;
  kind: DeliveryProposalKind;
  status: DeliveryProposalStatus;
  isReplacement: boolean;
  wasteRequestId: string;
  wasteRequestFolio: string;
  clientId: string;
  clientName: string;
  recurringWeekdays: WeekdayCode[];
  recurringFrom: string | null;
  recurringTo: string | null;
  replacesScheduledServiceId: string | null;
  replacesFixedRouteId: string | null;
  replacesDeliveryWindowId: string | null;
  createdFixedRouteId: string | null;
  observations: string | null;
  proposedAt: string;
  reviewedAt: string | null;
  reviewedByName: string | null;
  reviewAdjusted: boolean;
  rejectionReason: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  trips: DeliveryProposalTrip[];
};

export type DeliveryProposalDetail = DeliveryProposal & {
  current: DeliveryProposalCurrent | null;
  awaitingSiesa: boolean;
};

export type DeliveryProposalPage = {
  items: DeliveryProposal[];
  total: number;
  page: number;
  pageSize: number;
};

export type DeliveryProposalPendingLatest = {
  id: string;
  folio: string;
  clientName: string;
  proposedAt: string;
};

export type DeliveryProposalPendingCount = {
  count: number;
  latest: DeliveryProposalPendingLatest | null;
};
