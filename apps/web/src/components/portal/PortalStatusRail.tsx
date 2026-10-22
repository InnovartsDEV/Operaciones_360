import type { WasteRequest, WasteRequestDocument } from '@repo/shared';
import { AlarmClock, AlertTriangle, Check, Circle, XCircle } from 'lucide-react';
import { buildPortalTimeline, type TimelineStepState } from '../../lib/portal-timeline';
import { cn } from '../../lib/utils';

const STATE_MARKER: Record<TimelineStepState, string> = {
    done: 'bg-primary text-primary-foreground',
    current: 'bg-primary/15 text-primary ring-4 ring-primary/15',
    pending: 'bg-muted text-muted-foreground',
    warning: 'bg-amber-500/15 text-amber-700 ring-4 ring-amber-500/15 dark:text-amber-400',
    error: 'bg-destructive/12 text-destructive ring-4 ring-destructive/10',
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

export function PortalStatusRail({
    wasteRequest,
    documents,
}: {
    wasteRequest: WasteRequest;
    documents?: WasteRequestDocument[];
}) {
    const steps = buildPortalTimeline(wasteRequest, documents);

    return (
        <ol className="flex flex-col" aria-label="Progreso de la solicitud">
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
