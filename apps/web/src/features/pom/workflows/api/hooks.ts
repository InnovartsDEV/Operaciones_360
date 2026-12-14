import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
    CreateWorkflowDraft,
    OrderWorkflowView,
    SaveWorkflowDraft,
    WorkflowEditorCatalog,
    WorkflowSummary,
    WorkflowValidationResult,
    WorkflowVersionDetail,
} from '@repo/shared';
import { ApiError, apiClient } from '../../../../lib/api-client';

export const workflowsQueryKey = ['workflows'] as const;
export const workflowVersionQueryKey = (id: string) => ['workflows', 'version', id] as const;

export function useWorkflows() {
    return useQuery({
        queryKey: workflowsQueryKey,
        queryFn: () => apiClient.get<WorkflowSummary[]>('/api/workflows'),
    });
}

export function useWorkflowCatalog() {
    return useQuery({
        queryKey: ['workflows', 'catalog'],
        queryFn: () => apiClient.get<WorkflowEditorCatalog>('/api/workflows/catalog'),
        staleTime: Infinity,
    });
}

export function useWorkflowVersion(id: string | null) {
    return useQuery({
        queryKey: workflowVersionQueryKey(id ?? ''),
        queryFn: () => apiClient.get<WorkflowVersionDetail>(`/api/workflows/versions/${id}`),
        enabled: !!id,
        retry: (count, error) => (error as ApiError).statusCode !== 404 && count < 2,
    });
}

export function useCreateWorkflowDraft(workflowId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (body: CreateWorkflowDraft) =>
            apiClient.post<WorkflowVersionDetail>(`/api/workflows/${workflowId}/draft`, body),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: workflowsQueryKey }),
    });
}

export function useSaveWorkflowDraft(versionId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (body: SaveWorkflowDraft) =>
            apiClient.put<WorkflowVersionDetail>(`/api/workflows/versions/${versionId}`, body),
        onSuccess: (detail) => {
            queryClient.setQueryData(workflowVersionQueryKey(versionId), detail);
            void queryClient.invalidateQueries({ queryKey: workflowsQueryKey, exact: true });
        },
    });
}

export function useValidateWorkflowVersion(versionId: string) {
    return useMutation({
        mutationFn: () =>
            apiClient.post<WorkflowValidationResult>(`/api/workflows/versions/${versionId}/validate`, {}),
    });
}

export function usePublishWorkflowVersion(versionId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: () => apiClient.post<WorkflowVersionDetail>(`/api/workflows/versions/${versionId}/publish`, {}),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: ['workflows'] });
            await queryClient.invalidateQueries({ queryKey: ['order-workflow'] });
        },
    });
}

export function useDiscardWorkflowDraft(versionId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: () => apiClient.delete<void>(`/api/workflows/versions/${versionId}`),
        onSuccess: async () => {
            queryClient.removeQueries({ queryKey: workflowVersionQueryKey(versionId), exact: true });
            await queryClient.invalidateQueries({ queryKey: workflowsQueryKey, exact: true });
        },
    });
}

export async function loadOrderTransitionsByFolio(folio: string): Promise<OrderWorkflowView | null> {
    const page = await apiClient.get<{ items: { id: string; folio: string }[] }>(
        `/api/orders?search=${encodeURIComponent(folio)}&limit=5`,
    );
    const order = page.items.find((item) => item.folio.toUpperCase() === folio.trim().toUpperCase()) ?? page.items[0];
    if (!order) return null;
    return apiClient.get<OrderWorkflowView>(`/api/orders/${order.id}/transitions`);
}
