import type { AxleConfiguration } from './axle-configuration';
import type { VehicleDocumentView } from './vehicle-document';

export type Vehicle = {
    id: string;
    organizationId: string;
    clientId: string | null;
    clientName?: string | null;
    plate: string;
    name: string | null;
    vehicleTypeId: string | null;
    axleConfigurationId: string | null;
    axleConfiguration: Pick<AxleConfiguration, 'id' | 'designacion' | 'numeroEjes' | 'pesoMaximoKg' | 'toleranciaPositivaPct'> | null;
    codigoRunt: string | null;
    isActive: boolean;
    requiresExitWeighing: boolean;
    tareWeight: number | null;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
    documents: VehicleDocumentView[];
};
