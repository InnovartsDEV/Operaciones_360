import type { OrderWorkflowStages, OrderWorkflowStateRef } from '@repo/shared';
import { useOrderWorkflowStages } from '../api/workflow';

export function stageOffers(
    stages: OrderWorkflowStages | undefined,
    order: { workflowState: OrderWorkflowStateRef },
    action: string,
): boolean {
    return (
        stages?.states.find((state) => state.code === order.workflowState.code)?.actions.includes(action) ?? false
    );
}

export function useStageOffers() {
    const { data } = useOrderWorkflowStages();
    return (order: { workflowState: OrderWorkflowStateRef }, action: string) => stageOffers(data, order, action);
}
