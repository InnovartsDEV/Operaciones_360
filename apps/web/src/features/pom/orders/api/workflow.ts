import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
    OrderStatusHistoryEntry,
    OrderWorkflowStages,
    OrderWorkflowView,
    WasteRequest,
} from '@repo/shared';
import { apiClient } from '../../../../lib/api-client';
import { wasteRequestsQueryKey } from '../../../../lib/order-query-keys';

export const orderWorkflowQueryKey = ['order-workflow'] as const;

export const orderTransitionsQueryKey = (id: string) => ['waste-request', id, 'transitions'] as const;

export const orderHistoryQueryKey = (id: string) => ['waste-request', id, 'history'] as const;

export function useOrderWorkflowStages(enabled = true) {
    return useQuery({
        queryKey: orderWorkflowQueryKey,
        queryFn: () => apiClient.get<OrderWorkflowStages>('/api/orders/workflow'),
        staleTime: 5 * 60_000,
        enabled,
    });
}

export function useOrderTransitions(id: string | null | undefined) {
    return useQuery({
        queryKey: orderTransitionsQueryKey(id ?? ''),
        queryFn: () => apiClient.get<OrderWorkflowView>(`/api/orders/${id}/transitions`),
        enabled: !!id,
    });
}

export function useOrderHistory(id: string | null | undefined, enabled = true) {
    return useQuery({
        queryKey: orderHistoryQueryKey(id ?? ''),
        queryFn: () => apiClient.get<OrderStatusHistoryEntry[]>(`/api/orders/${id}/history`),
        enabled: !!id && enabled,
    });
}

async function refreshOrder(queryClient: ReturnType<typeof useQueryClient>, id: string) {
    await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
    await queryClient.invalidateQueries({ queryKey: ['waste-request', id] });
}

export function useApplyOrderAction(id: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (body: { action: string; reason?: string }) =>
            apiClient.post<WasteRequest>(`/api/orders/${id}/transitions`, body),
        onSuccess: () => refreshOrder(queryClient, id),
    });
}

export function useToggleOrderRequirement(id: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ code, checked }: { code: string; checked: boolean }) =>
            checked
                ? apiClient.post<unknown>(`/api/orders/${id}/requirements/${code}`, {})
                : apiClient.delete<unknown>(`/api/orders/${id}/requirements/${code}`),
        onSuccess: () => refreshOrder(queryClient, id),
    });
}
