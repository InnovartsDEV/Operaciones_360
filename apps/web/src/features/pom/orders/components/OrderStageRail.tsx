import { Check } from 'lucide-react';
import {
    asOrderStageTone,
    ORDER_STAGE_CATEGORY_ORDER,
    type OrderWorkflowStateRef,
    type WorkflowStateCategory,
} from '@repo/shared';
import { cn } from '@/lib/utils';
import { useHasModule } from '../../../../lib/permissions';
import { useOrderWorkflowStages } from '../api/workflow';
import { orderStageToneClasses } from './waste-request-status-badge';

const OFF_PATH: readonly WorkflowStateCategory[] = ['BLOCKED', 'CANCELLED'];
const QUOTE_CATEGORIES: readonly WorkflowStateCategory[] = ['QUOTING', 'QUOTED'];

type RailStep = { code: string; name: string; index: number; current: boolean };

function railSteps(states: readonly OrderWorkflowStateRef[], current: OrderWorkflowStateRef, quotesEnabled: boolean): RailStep[] {
    const seen = new Set<WorkflowStateCategory>();
    const steps: RailStep[] = [];
    states.forEach((state, index) => {
        if (OFF_PATH.includes(state.category) || seen.has(state.category)) return;
        if (!quotesEnabled && QUOTE_CATEGORIES.includes(state.category)) return;
        seen.add(state.category);
        const isCurrent = state.code === current.code;
        steps.push({ code: state.code, name: isCurrent ? current.name : state.name, index, current: isCurrent });
    });
    steps.sort(
        (a, b) =>
            ORDER_STAGE_CATEGORY_ORDER.indexOf(states[a.index].category) -
                ORDER_STAGE_CATEGORY_ORDER.indexOf(states[b.index].category) || a.index - b.index,
    );
    if (!steps.some((step) => step.current)) {
        const index = states.findIndex((state) => state.code === current.code);
        const step = { code: current.code, name: current.name, index: index < 0 ? states.length : index, current: true };
        const at = steps.findIndex((candidate) => candidate.index > step.index);
        steps.splice(at < 0 ? steps.length : at, 0, step);
    }
    return steps;
}

export function OrderStageRail({ stage }: { stage: OrderWorkflowStateRef }) {
    const { data } = useOrderWorkflowStages();
    const quotesEnabled = useHasModule('QUOTES');
    if (!data || data.states.length === 0) return null;
    const steps = railSteps(data.states, stage, quotesEnabled);
    const currentAt = steps.findIndex((step) => step.current);
    const cancelled = stage.category === 'CANCELLED';
    const tone = orderStageToneClasses(asOrderStageTone(stage.color));

    return (
        <ol aria-label="Etapas de la solicitud" className="flex flex-wrap items-center gap-x-1 gap-y-2 text-xs">
            {steps.map((step, position) => {
                const done = !cancelled && position < currentAt;
                return (
                    <li key={step.code} className="flex items-center gap-1">
                        {position > 0 && (
                            <span aria-hidden className={cn('h-px w-3 sm:w-5', done || step.current ? 'bg-foreground/40' : 'bg-border')} />
                        )}
                        <span
                            aria-current={step.current ? 'step' : undefined}
                            className={cn(
                                'flex items-center gap-1.5 rounded-full px-2 py-0.5',
                                step.current ? cn('border font-medium', tone.badge) : done ? 'text-foreground' : 'text-muted-foreground',
                            )}
                        >
                            {done ? (
                                <Check aria-hidden className="size-3 text-muted-foreground" />
                            ) : (
                                <span
                                    aria-hidden
                                    className={cn(
                                        'size-1.5 shrink-0 rounded-full',
                                        step.current ? tone.dot : 'border border-muted-foreground/60',
                                    )}
                                />
                            )}
                            {step.name}
                        </span>
                    </li>
                );
            })}
        </ol>
    );
}
