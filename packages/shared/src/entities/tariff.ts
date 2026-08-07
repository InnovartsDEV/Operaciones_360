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

// Lo que el wizard necesita para pintar el selector — ya resuelto el valor
// efectivo (negociado si existe, si no el de catálogo).
export type SelectableTariff = {
    id: string;
    name: string;
    value: number;
    vehicleTypeId: string | null;
    isNegotiated: boolean;
};
