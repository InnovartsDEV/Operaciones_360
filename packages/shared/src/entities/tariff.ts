export type TariffStatus = 'ACTIVA' | 'INACTIVA' | 'VENCIDA';

export type Tariff = {
    id: string;
    organizationId: string;
    name: string;
    value: number;
    annualIncreasePercent: number;
    status: TariffStatus;
    expiresAt: string | null;
    vehicleTypeId: string | null;
    wasteTypeId: string | null;
    tratamientoId: string | null;
    valueUpdatedAt: string | null;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
};

export type ClientTariff = {
    id: string;
    clientId: string;
    tariffId: string;
    negotiatedValue: number | null;
    validFrom: string | null;
    validUntil: string | null;
    createdAt: string;
    updatedAt: string;
};

export type ClientTariffWithTariff = ClientTariff & { tariff: Tariff };

export type SelectableTariff = {
    id: string;
    name: string;
    value: number;
    vehicleTypeId: string | null;
    wasteTypeId: string | null;
    tratamientoId: string | null;
    isNegotiated: boolean;
};
