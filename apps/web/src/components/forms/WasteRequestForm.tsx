import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type {
    CreateWasteRequest,
    WasteRequest,
    WasteRequestDocument,
    WasteRequestDraftCreated,
    WasteRequestPrecheckResult,
    WasteTypeCatalog,
} from '@repo/shared';
import { apiClient } from '../../lib/api-client';
import { WASTE_REQUEST_CATALOG_CODES, useParametersForType } from '../../lib/waste-request-catalogs';
import { WasteRequestWizard } from '../waste-request-wizard/WasteRequestWizard';
import type { Catalogs, WizardTransport } from '../waste-request-wizard/types';
import { Skeleton } from '../ui/skeleton';

export const wasteRequestsQueryKey = ['waste-requests'] as const;

export function WasteRequestForm({
    onDone,
    chrome = 'dialog',
    doneLabel,
}: {
    onDone: () => void;
    chrome?: 'dialog' | 'standalone';
    doneLabel?: string;
}) {
    const queryClient = useQueryClient();

    const documentType = useParametersForType(WASTE_REQUEST_CATALOG_CODES.documentType);
    const wasteType = useParametersForType(WASTE_REQUEST_CATALOG_CODES.wasteType);
    const measurementUnit = useParametersForType(WASTE_REQUEST_CATALOG_CODES.measurementUnit);
    const vehicleType = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType);
    const pickupFrequency = useParametersForType(WASTE_REQUEST_CATALOG_CODES.pickupFrequency);
    const requiredDocument = useParametersForType(WASTE_REQUEST_CATALOG_CODES.requiredDocument);
    const formTemplate = useParametersForType(WASTE_REQUEST_CATALOG_CODES.formTemplate);
    const dataPolicy = useParametersForType(WASTE_REQUEST_CATALOG_CODES.dataPolicy);
    const approvalDocument = useParametersForType(WASTE_REQUEST_CATALOG_CODES.approvalDocument);

    const catalogs: Catalogs | undefined =
        documentType.data &&
        wasteType.data &&
        measurementUnit.data &&
        vehicleType.data &&
        pickupFrequency.data &&
        requiredDocument.data &&
        formTemplate.data &&
        dataPolicy.data &&
        approvalDocument.data
            ? {
                  documentType: documentType.data,
                  wasteType: wasteType.data,
                  measurementUnit: measurementUnit.data,
                  vehicleType: vehicleType.data,
                  pickupFrequency: pickupFrequency.data,
                  requiredDocument: requiredDocument.data,
                  formTemplate: formTemplate.data,
                  dataPolicy: dataPolicy.data,
                  approvalDocument: approvalDocument.data,
              }
            : undefined;

    const transport: WizardTransport = useMemo(
        () => ({
            onPrecheck: (documentNumber: string) =>
                apiClient.post<WasteRequestPrecheckResult>('/api/waste-requests/precheck', {
                    documentNumber,
                }),
            onCatalogByWasteType: (wasteTypeId: string, documentNumber: string) =>
                apiClient.get<WasteTypeCatalog>(
                    `/api/waste-requests/catalogs/by-waste-type?wasteTypeId=${encodeURIComponent(
                        wasteTypeId,
                    )}&documentNumber=${encodeURIComponent(documentNumber)}`,
                ),
            onCreateDraft: (documentNumber: string) =>
                apiClient.post<WasteRequestDraftCreated>('/api/waste-requests/drafts', {
                    documentNumber,
                }),
            onUploadDraftDocument: (draftId, documentKind, file) => {
                const formData = new FormData();
                formData.append('documentKind', documentKind);
                formData.append('file', file);
                return apiClient.postForm<WasteRequestDocument>(
                    `/api/waste-requests/drafts/${draftId}/documents`,
                    formData,
                );
            },
            onSubmit: async (dto: CreateWasteRequest, opts) => {
                const result = opts.draftId
                    ? await apiClient.post<WasteRequest>(
                          `/api/waste-requests/drafts/${opts.draftId}/submit`,
                          dto,
                      )
                    : await apiClient.post<WasteRequest>('/api/waste-requests', dto);
                await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
                return result;
            },
        }),
        [queryClient],
    );

    if (!catalogs) {
        return <Skeleton className="h-96 w-full" />;
    }

    return (
        <WasteRequestWizard
            chrome={chrome}
            catalogs={catalogs}
            onDone={onDone}
            transport={transport}
            doneLabel={doneLabel}
        />
    );
}
