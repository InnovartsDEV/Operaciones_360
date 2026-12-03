import type { TariffStatus } from './tariff';

type CodeNameRef = { id: string; code: string; name: string };

export type TarifaResiduo = {
    id: string;
    organizationId: string;
    name: string;
    wasteTypeId: string;
    tratamientoId: string | null;
    measurementUnitId: string;
    value: number;
    annualIncreasePercent: number;
    status: TariffStatus;
    expiresAt: string | null;
    valueUpdatedAt: string | null;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
    wasteType: CodeNameRef | null;
    tratamiento: CodeNameRef | null;
    measurementUnit: CodeNameRef | null;
    disposalSite: CodeNameRef | null;
};

export type TarifaVehiculo = {
    id: string;
    organizationId: string;
    name: string;
    vehicleTypeId: string;
    value: number;
    annualIncreasePercent: number;
    status: TariffStatus;
    expiresAt: string | null;
    valueUpdatedAt: string | null;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
    vehicleType: CodeNameRef | null;
};

export type ClienteTarifaResiduo = {
    id: string;
    clientId: string;
    tarifaResiduoId: string;
    negotiatedValue: number | null;
    validFrom: string | null;
    validUntil: string | null;
    createdAt: string;
    updatedAt: string;
};

export type ClienteTarifaVehiculo = {
    id: string;
    clientId: string;
    tarifaVehiculoId: string;
    negotiatedValue: number | null;
    validFrom: string | null;
    validUntil: string | null;
    createdAt: string;
    updatedAt: string;
};

export type ClienteTarifaResiduoWithTarifa = ClienteTarifaResiduo & { tarifaResiduo: TarifaResiduo };

export type ClienteTarifaVehiculoWithTarifa = ClienteTarifaVehiculo & { tarifaVehiculo: TarifaVehiculo };

export type SelectableTarifaResiduo = {
    id: string;
    name: string;
    value: number;
    listValue: number;
    wasteTypeId: string;
    tratamientoId: string | null;
    measurementUnitId: string;
    measurementUnitName: string | null;
    isNegotiated: boolean;
};

export type SelectableTarifaVehiculo = {
    id: string;
    name: string;
    value: number;
    listValue: number;
    vehicleTypeId: string;
    isNegotiated: boolean;
};
