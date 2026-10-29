import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { AssignmentNotificationSummary, ScheduledService, UpdateScheduledService } from '@repo/shared';
import { apiClient, ApiError } from '@/lib/api-client';
import { schedulingKeys } from './query-keys';
import { assignmentToast } from '../lib/assignment-toast';

export type UpdateScheduledServiceVariables = {
    serviceId: string;
    body: UpdateScheduledService;
    linkedToWasteRequest: boolean;
};

export function useUpdateScheduledService(onSaved: () => void) {
    const queryClient = useQueryClient();
    return useMutation<
        { data: ScheduledService; meta?: { notification?: AssignmentNotificationSummary } },
        ApiError,
        UpdateScheduledServiceVariables
    >({
        mutationFn: ({ serviceId, body }) =>
            apiClient.patchWithMeta<ScheduledService>(`/api/scheduled-services/${serviceId}`, body),
        onSuccess: async ({ meta }, { linkedToWasteRequest }) => {
            assignmentToast('Servicio actualizado.', meta?.notification);
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.routeSchedule() });
            if (linkedToWasteRequest) {
                await queryClient.invalidateQueries({ queryKey: ['waste-requests'] });
            }
            onSaved();
        },
    });
}
