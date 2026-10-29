export type AxleConfiguration = {
    id: string;
    organizationId: string;
    vehicleTypeId: string;
    vehicleType: { id: string; code: string; name: string } | null;
    designacion: string;
    numeroEjes: number | null;
    pesoMaximoKg: number | null;
    toleranciaPositivaPct: number | null;
    active: boolean;
    createdAt: string;
    updatedAt: string;
};
