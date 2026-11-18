import type { DisposalTripStatus, NetWeightMethod, ParkEntryType } from './disposal-trip';

export const CLIENT_WEIGHING_REPORT_STATUSES = ['PENDIENTE', 'COMPLETO', 'CON_NOVEDAD'] as const;
export type ClientWeighingReportStatus = (typeof CLIENT_WEIGHING_REPORT_STATUSES)[number];

export const CLIENT_WEIGHING_REPORT_STATUS_LABEL: Record<ClientWeighingReportStatus, string> = {
    PENDIENTE: 'Pendiente',
    COMPLETO: 'Completo',
    CON_NOVEDAD: 'Con novedad',
};

export type ClientWeighingReportRow = {
    id: string;
    tripId: string;
    ticketNumber: number | null;
    serviceDate: string;
    entryAt: string | null;
    exitAt: string | null;
    clientName: string;
    plate: string;
    entryType: ParkEntryType;
    driverName: string | null;
    generatorIds: string[];
    generatorName: string;
    wasteTypeIds: string[];
    wasteTypeName: string;
    treatmentName: string | null;
    requestedKg: number | null;
    fullWeight: number | null;
    emptyWeight: number | null;
    netWeight: number | null;
    netWeightMethod: NetWeightMethod | null;
    sharedTrip: boolean;
    differenceKg: number | null;
    observations: string | null;
    tripStatus: DisposalTripStatus;
    status: ClientWeighingReportStatus;
};

export type ClientWeighingReportOption = { id: string; name: string };

export type ClientWeighingReport = {
    rows: ClientWeighingReportRow[];
    wasteTypes: ClientWeighingReportOption[];
    generators: ClientWeighingReportOption[];
    plates: string[];
};
