import type { OrderWorkflowStateRef } from '../workflow/order-stage';
import type { WeekdayCode } from '../schemas/fixed-route';
import type { WasteRequestStatus } from './waste-request';

export type ClientFleetVehicle = {
    id: string;
    clientId: string;
    plate: string;
    name: string | null;
    vehicleTypeId: string | null;
    vehicleTypeName: string | null;
    axleConfigurationId: string | null;
    axleConfigurationName: string | null;
    codigoRunt: string | null;
    requiresExitWeighing: boolean;
    tareWeight: number | null;
    isActive: boolean;
    createdAt: string;
};

export type ClientFleetDriver = {
    id: string;
    clientId: string;
    name: string;
    phone: string | null;
    typeDocument: string;
    numberDocument: string;
    isActive: boolean;
    createdAt: string;
};

export type ClientFleet = {
    vehicles: ClientFleetVehicle[];
    drivers: ClientFleetDriver[];
};

export type ClientDeliveryReferenceWaste = {
    wasteTypeId: string;
    wasteTypeName: string;
    measurementUnitId: string;
    measurementUnitName: string | null;
};

export type ClientDeliveryReference = {
    wasteRequestId: string;
    folio: string;
    status: WasteRequestStatus;
    workflowState: OrderWorkflowStateRef;
    contractStartDate: string | null;
    contractEndDate: string | null;
    wastes: ClientDeliveryReferenceWaste[];
};

export const CLIENT_OVERDUE_CARTERA_BLOCK_MESSAGE =
    'Esta acción está bloqueada porque te encuentras con cartera vencida, por favor comunícate con el Área Comercial.';

export type ClientDeliveryCarteraStatus = {
    blocked: boolean;
    message: string | null;
};

export type ClientRecurringDeliveryStatus ='ACTIVA' | 'PAUSADA' | 'TERMINADA';

export type ClientRecurringDelivery = {
    id: string;
    referenceWasteRequestId: string | null;
    referenceFolio: string | null;
    weekdays: WeekdayCode[];
    time: string | null;
    startDate: string | null;
    endDate: string | null;
    vehiclePlate: string | null;
    driverName: string | null;
    status: ClientRecurringDeliveryStatus;
    wastes: { wasteTypeName: string; quantity: number | null; unitName: string | null }[];
};

export type ClientArrivalResult = {
    tripId: string;
    serviceIds: string[];
};
