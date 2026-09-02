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
import { useWasteRequestCatalogs } from '../../lib/waste-request-catalogs';
import { WasteRequestWizard } from '../waste-request-wizard/WasteRequestWizard';
import type { WizardTransport } from '../waste-request-wizard/types';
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

    const { data: catalogs } = useWasteRequestCatalogs();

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
                void queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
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
