import { memo } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export type StepState = 'completed' | 'active' | 'pending' | 'disabled';

export type StepperStep = {
    label: string;
    state: StepState;
    onClick?: () => void;
};

export const Stepper = memo(function Stepper({ steps }: { steps: StepperStep[] }) {
    const total = steps.length;
    const activeIndex = steps.findIndex((step) => step.state === 'active');

    return (
        <div className="flex flex-col gap-2">
            <ol className="hidden w-full items-start sm:flex">
                {steps.map((step, index) => {
                    const filled = step.state === 'completed' || step.state === 'active';
                    const isDisabled = step.state === 'disabled';
                    const prevFilled = index > 0 && steps[index - 1].state === 'completed';
                    const clickable = !!step.onClick && step.state !== 'disabled';

                    return (
                        <li
                            key={step.label}
                            className={cn('flex flex-1 flex-col items-center', isDisabled && 'opacity-50')}
                        >
                            <div className="flex w-full items-center">
                                <div
                                    className={cn(
                                        'h-0.5 flex-1 transition-colors',
                                        index === 0
                                            ? 'bg-transparent'
                                            : prevFilled
                                              ? 'bg-primary'
                                              : 'bg-border',
                                    )}
                                />
                                <button
                                    type="button"
                                    disabled={!clickable}
                                    onClick={step.onClick}
                                    className={cn(
                                        'flex size-8 shrink-0 items-center justify-center rounded-full border text-sm font-medium transition-colors',
                                        filled
                                            ? 'border-primary bg-primary text-primary-foreground'
                                            : 'border-border bg-background text-muted-foreground',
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
                                <div
                                    className={cn(
                                        'h-0.5 flex-1 transition-colors',
                                        index === steps.length - 1
                                            ? 'bg-transparent'
                                            : step.state === 'completed'
                                              ? 'bg-primary'
                                              : 'bg-border',
                                    )}
                                />
                            </div>
                            <span
                                className={cn(
                                    'mt-1.5 text-center text-xs',
                                    filled ? 'font-medium text-foreground' : 'text-muted-foreground',
                                )}
                            >
                                {step.label}
                            </span>
                        </li>
                    );
                })}
            </ol>

            <div className="flex items-center gap-1.5 sm:hidden">
                {steps.map((step, index) => {
                    const clickable = !!step.onClick && step.state !== 'disabled';
                    const filled = step.state === 'completed' || step.state === 'active';
                    return (
                        <button
                            key={step.label}
                            type="button"
                            disabled={!clickable}
                            onClick={step.onClick}
                            aria-label={`Paso ${index + 1}: ${step.label}`}
                            aria-current={step.state === 'active' ? 'step' : undefined}
                            className={cn(
                                'flex size-8 shrink-0 items-center justify-center rounded-full border text-xs font-medium transition-colors',
                                filled
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : 'border-border bg-background text-muted-foreground',
                                clickable ? 'cursor-pointer hover:opacity-90' : 'cursor-default',
                            )}
                        >
                            {step.state === 'completed' ? (
                                <Check className="size-4" aria-hidden="true" />
                            ) : (
                                index + 1
                            )}
                        </button>
                    );
                })}
                <span className="ml-1 min-w-0 truncate text-xs text-muted-foreground">
                    Paso {activeIndex + 1} de {total}
                    {activeIndex >= 0 && (
                        <span className="block truncate text-sm font-medium text-foreground">
                            {steps[activeIndex]?.label}
                        </span>
                    )}
                </span>
            </div>
        </div>
    );
});
