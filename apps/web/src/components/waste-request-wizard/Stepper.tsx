import { Check } from 'lucide-react';
import { cn } from '../../lib/utils';

export type StepState = 'completed' | 'active' | 'pending' | 'disabled';
export type StepperStep = {
    label: string;
    state: StepState;
    onClick?: () => void;
};

// No green "success" in this palette — completed/active both read as the
// single Blaze accent (filled vs outlined, same metaphor Badge already uses
// for default/outline), pending/disabled stay on the neutral border token.
export function Stepper({ steps }: { steps: StepperStep[] }) {
    return (
        <ol className="flex w-full items-start">
            {steps.map((step, index) => {
                const filled = step.state === 'completed' || step.state === 'active';
                const isDisabled = step.state === 'disabled';
                const prevFilled = index > 0 && steps[index - 1].state === 'completed';
                const clickable = !!step.onClick && step.state === 'completed';

                return (
                    <li
                        key={step.label}
                        className={cn('flex flex-1 flex-col items-center', isDisabled && 'opacity-50')}
                    >
                        <div className="flex w-full items-center">
                            {index > 0 && (
                                <div
                                    className={cn('h-px flex-1', prevFilled ? 'bg-primary' : 'bg-border')}
                                />
                            )}
                            <button
                                type="button"
                                disabled={!clickable}
                                onClick={step.onClick}
                                className={cn(
                                    'flex size-8 shrink-0 items-center justify-center rounded-full border text-sm font-medium',
                                    filled
                                        ? 'border-primary bg-primary text-primary-foreground'
                                        : 'border-border text-muted-foreground',
                                    clickable && 'cursor-pointer hover:opacity-90',
                                    !clickable && 'cursor-default',
                                )}
                            >
                                {step.state === 'completed' ? (
                                    <Check className="size-4" />
                                ) : (
                                    index + 1
                                )}
                            </button>
                            {index < steps.length - 1 && (
                                <div
                                    className={cn(
                                        'h-px flex-1',
                                        step.state === 'completed' ? 'bg-primary' : 'bg-border',
                                    )}
                                />
                            )}
                        </div>
                        <span
                            className={cn(
                                'mt-1.5 hidden text-center text-xs sm:block',
                                filled ? 'font-medium text-foreground' : 'text-muted-foreground',
                            )}
                        >
                            {step.label}
                        </span>
                    </li>
                );
            })}
        </ol>
    );
}
