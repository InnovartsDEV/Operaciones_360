import type { WasteRequest, WasteRequestDocument } from '@repo/shared';
import { AlarmClock, AlertTriangle, Check, Circle, XCircle } from 'lucide-react';
import { useOrganizationName } from '../../../../lib/organization-name';
import { buildPortalTimeline, type TimelineStepState } from '../lib/portal-timeline';
import { cn } from '../../../../lib/utils';
import { usePortalTerms } from '../lib/portal-terms';
import { SOFT_TINT_CLASS } from '../../../../lib/tone-colors';

const STATE_MARKER: Record<TimelineStepState, string> = {
    done: 'bg-primary text-primary-foreground',
    current: 'bg-primary/15 text-primary ring-4 ring-primary/15',
    pending: 'bg-muted text-muted-foreground',
    warning: `${SOFT_TINT_CLASS.warning} ring-4 ring-amber-500/15`,
    error: 'bg-destructive/12 text-destructive ring-4 ring-destructive/10',
};

const STEP_MARKER: Record<TimelineStepState, string> = {
    done: 'border-primary bg-primary text-primary-foreground',
    current: 'border-primary bg-background text-primary ring-4 ring-primary/15',
    pending: 'border-border bg-background text-muted-foreground',
    warning: `border-amber-500/40 ${SOFT_TINT_CLASS.warning} ring-4 ring-amber-500/15`,
    error: 'border-destructive/40 bg-destructive/12 text-destructive ring-4 ring-destructive/10',
};

const STATE_LABEL: Record<TimelineStepState, string> = {
    done: 'Completado',
    current: 'En curso',
    pending: 'Pendiente',
    warning: 'En revisión',
    error: 'Requiere atención',
};

function StepIcon({ state, stepKey }: { state: TimelineStepState; stepKey: string }) {
    if (state === 'done') return <Check className="size-3.5" aria-hidden="true" />;
    if (state === 'warning') return <AlertTriangle className="size-3.5" aria-hidden="true" />;
    if (state === 'error') {
        return stepKey === 'programada' ? (
            <AlarmClock className="size-3.5" aria-hidden="true" />
        ) : (
            <XCircle className="size-3.5" aria-hidden="true" />
        );
    }
    if (state === 'current') return <span className="size-2 rounded-full bg-primary" aria-hidden="true" />;
    return <Circle className="size-2" aria-hidden="true" />;
}

function NumberedStepIcon({
    state,
    stepKey,
    index,
}: {
    state: TimelineStepState;
    stepKey: string;
    index: number;
}) {
    if (state === 'done') return <Check className="size-4" aria-hidden="true" />;
    if (state === 'warning') return <AlertTriangle className="size-4" aria-hidden="true" />;
    if (state === 'error') {
        return stepKey === 'programada' ? (
            <AlarmClock className="size-4" aria-hidden="true" />
        ) : (
            <XCircle className="size-4" aria-hidden="true" />
        );
    }
    return <span className="text-[13px] font-semibold tabular-nums">{index + 1}</span>;
}

export type RailStep = {
    key: string;
    title: string;
    description: string | null;
    date: string | null;
    state: TimelineStepState;
};

function reachedIndex(steps: RailStep[]): number {
    return steps.reduce(
        (last, step, index) => (step.state === 'pending' ? last : index),
        0,
    );
}

export function PortalStatusRail({
    wasteRequest,
    documents,
    orientation = 'vertical',
    showProgress = false,
}: {
    wasteRequest: WasteRequest;
    documents?: WasteRequestDocument[];
    orientation?: 'vertical' | 'horizontal';
    showProgress?: boolean;
}) {
    const terms = usePortalTerms();
    const organizationName = useOrganizationName();
    return (
        <PortalStepRail
            steps={buildPortalTimeline(wasteRequest, documents, organizationName, terms)}
            orientation={orientation}
            showProgress={showProgress}
            ariaLabel="Progreso de la solicitud"
        />
    );
}

export function PortalStepRail({
    steps,
    orientation = 'vertical',
    showProgress = false,
    ariaLabel,
}: {
    steps: RailStep[];
    orientation?: 'vertical' | 'horizontal';
    showProgress?: boolean;
    ariaLabel: string;
}) {
    if (orientation === 'horizontal') {
        const progress = Math.round(((reachedIndex(steps) + 1) / steps.length) * 100);

        return (
            <div className="flex flex-col gap-4">
                <ol className="flex w-full items-start" aria-label={ariaLabel}>
                    {steps.map((step, index) => {
                        const active =
                            step.state === 'current' ||
                            step.state === 'warning' ||
                            step.state === 'error';
                        const leadingFilled = index > 0 && steps[index - 1].state === 'done';
                        const trailingFilled = step.state === 'done';

                        return (
                            <li
                                key={step.key}
                                className="flex min-w-0 flex-1 flex-col items-center gap-2"
                                aria-current={active ? 'step' : undefined}
                            >
                                <div className="flex w-full items-center">
                                    <span
                                        className={cn(
                                            'h-0.5 flex-1 transition-colors',
                                            index === 0
                                                ? 'bg-transparent'
                                                : leadingFilled
                                                  ? 'bg-primary'
                                                  : 'bg-border',
                                        )}
                                        aria-hidden="true"
                                    />
                                    <span
                                        className={cn(
                                            'flex size-9 shrink-0 items-center justify-center rounded-full border text-sm font-medium transition-colors',
                                            STEP_MARKER[step.state],
                                        )}
                                    >
                                        <NumberedStepIcon
                                            state={step.state}
                                            stepKey={step.key}
                                            index={index}
                                        />
                                    </span>
                                    <span
                                        className={cn(
                                            'h-0.5 flex-1 transition-colors',
                                            index === steps.length - 1
                                                ? 'bg-transparent'
                                                : trailingFilled
                                                  ? 'bg-primary'
                                                  : 'bg-border',
                                        )}
                                        aria-hidden="true"
                                    />
                                </div>
                                <div className="flex w-full min-w-0 flex-col items-center gap-0.5 px-1 text-center">
                                    <span
                                        className={cn(
                                            'text-xs leading-tight',
                                            step.state === 'pending'
                                                ? 'text-muted-foreground'
                                                : 'font-medium text-foreground',
                                            step.state === 'error' && 'text-destructive',
                                        )}
                                    >
                                        {step.title}
                                        <span className="sr-only"> ({STATE_LABEL[step.state]})</span>
                                    </span>
                                    {step.date && (
                                        <span className="text-[11px] text-muted-foreground tabular-nums">
                                            {step.date}
                                        </span>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ol>

                {showProgress && (
                    <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                        <div
                            className="h-full rounded-full bg-primary transition-all duration-300"
                            style={{ width: `${Math.max(4, progress)}%` }}
                        />
                    </div>
                )}
            </div>
        );
    }

    return (
        <ol className="flex flex-col" aria-label={ariaLabel}>
            {steps.map((step, index) => {
                const active = step.state === 'current' || step.state === 'warning' || step.state === 'error';
                const last = index === steps.length - 1;
                return (
                    <li
                        key={step.key}
                        className="relative flex gap-3 pb-5 last:pb-0"
                        aria-current={active ? 'step' : undefined}
                    >
                        {!last && (
                            <span
                                className={cn(
                                    'absolute top-7 bottom-0 left-3 w-px -translate-x-1/2',
                                    step.state === 'done' ? 'bg-primary/45' : 'bg-border',
                                )}
                                aria-hidden="true"
                            />
                        )}
                        <span
                            className={cn(
                                'relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full',
                                STATE_MARKER[step.state],
                            )}
                        >
                            <StepIcon state={step.state} stepKey={step.key} />
                        </span>
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-0.5">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                                <p
                                    className={cn(
                                        'text-sm',
                                        step.state === 'pending'
                                            ? 'text-muted-foreground'
                                            : 'font-medium text-foreground',
                                        step.state === 'error' && 'text-destructive',
                                    )}
                                >
                                    {step.title}
                                    <span className="sr-only"> ({STATE_LABEL[step.state]})</span>
                                </p>
                                {step.date && (
                                    <span className="text-xs text-muted-foreground tabular-nums">{step.date}</span>
                                )}
                            </div>
                            {step.description && (
                                <p className="text-[13px] leading-snug text-muted-foreground">{step.description}</p>
                            )}
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}
