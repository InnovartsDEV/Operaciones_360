import { BadRequestException } from '@nestjs/common';
import {
  ORDER_WORKFLOW_CURRENT_TEMPLATE,
  type OrderWorkflowStateRef,
  type WorkflowTransition,
} from '@repo/shared';
import { isDedicatedOrderAction } from '../domain/order-transition';

const definition = ORDER_WORKFLOW_CURRENT_TEMPLATE.definition;

export function templateStage(status: string): OrderWorkflowStateRef {
  const state = definition.states.find(
    (candidate) => candidate.code === status,
  );
  if (!state) throw new Error(`La plantilla no tiene la etapa ${status}`);
  return {
    code: state.code,
    name: state.name,
    clientName: null,
    category: state.category,
    color: state.color ?? null,
  };
}

export function withTemplateStage<T extends { status: string }>(
  order: T,
): T & { workflowState: OrderWorkflowStateRef } {
  return { ...order, workflowState: templateStage(order.status) };
}

export function templateOffers(
  order: { status: string },
  action: string,
): Promise<boolean> {
  return Promise.resolve(
    definition.transitions.some(
      (transition) =>
        transition.from === order.status && transition.action === action,
    ),
  );
}

export function templateManualOption(input: {
  status: string;
  to?: string;
  action?: string;
}): Promise<WorkflowTransition> {
  const found = [...definition.transitions]
    .sort((a, b) => a.priority - b.priority)
    .find(
      (transition) =>
        transition.from === input.status &&
        transition.trigger === 'MANUAL' &&
        !isDedicatedOrderAction(transition.action) &&
        (input.action === undefined || transition.action === input.action) &&
        (input.to === undefined || transition.to === input.to),
    );
  if (!found) {
    return Promise.reject(
      new BadRequestException(
        `Transición de estado no permitida: ${input.status} → ${input.to ?? input.action}.`,
      ),
    );
  }
  return Promise.resolve(found);
}
