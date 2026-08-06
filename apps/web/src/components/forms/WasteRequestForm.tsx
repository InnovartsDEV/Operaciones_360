import { useQueryClient } from '@tanstack/react-query';
import type { CreateWasteRequest, WasteRequest, WasteRequestDocument } from '@repo/shared';
import { apiClient } from '../../lib/api-client';
import { WASTE_REQUEST_CATALOG_CODES, useParametersForType } from '../../lib/waste-request-catalogs';
import { WasteRequestWizard } from '../waste-request-wizard/WasteRequestWizard';
import type { Catalogs } from '../waste-request-wizard/types';
import { Skeleton } from '../ui/skeleton';

export const wasteRequestsQueryKey = ['waste-requests'] as const;

export function WasteRequestForm({ onDone }: { onDone: () => void }) {
    const queryClient = useQueryClient();

    const documentType = useParametersForType(WASTE_REQUEST_CATALOG_CODES.documentType);
    const wasteType = useParametersForType(WASTE_REQUEST_CATALOG_CODES.wasteType);
    const measurementUnit = useParametersForType(WASTE_REQUEST_CATALOG_CODES.measurementUnit);
    const vehicleType = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType);
    const pickupFrequency = useParametersForType(WASTE_REQUEST_CATALOG_CODES.pickupFrequency);
    const requiredDocument = useParametersForType(WASTE_REQUEST_CATALOG_CODES.requiredDocument);

    const catalogs: Catalogs | undefined =
        documentType.data &&
        wasteType.data &&
        measurementUnit.data &&
        vehicleType.data &&
        pickupFrequency.data &&
        requiredDocument.data
            ? {
                  documentType: documentType.data,
                  wasteType: wasteType.data,
                  measurementUnit: measurementUnit.data,
                  vehicleType: vehicleType.data,
                  pickupFrequency: pickupFrequency.data,
                  requiredDocument: requiredDocument.data,
              }
            : undefined;

    if (!catalogs) {
        return <Skeleton className="h-96 w-full" />;
    }

    return (
        <WasteRequestWizard
            chrome="dialog"
            catalogs={catalogs}
            onDone={onDone}
            onCreate={async (dto: CreateWasteRequest) => {
                const result = await apiClient.post<WasteRequest>('/api/waste-requests', dto);
                await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
                return result;
            }}
            onUploadDocument={(wasteRequestId, documentKind, file) => {
                const formData = new FormData();
                formData.append('documentKind', documentKind);
                formData.append('file', file);
                return apiClient.postForm<WasteRequestDocument>(
                    `/api/waste-requests/${wasteRequestId}/documents`,
                    formData,
                );
            }}
        />
    );
}
