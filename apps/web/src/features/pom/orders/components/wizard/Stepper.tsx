import { memo } from 'react';
import { Check } from 'lucide-react';
import { cn } from '../../../../../lib/utils';

export type StepState = 'completed' | 'active' | 'pending' | 'disabled';
export type StepperStep = {
    label: string;
    state: StepState;
    onClick?: () => void;
};

export const Stepper = memo(function Stepper({ steps }: { steps: StepperStep[] }) {
    const total = steps.length;
    const activeIndex = steps.findIndex((s) => s.state === 'active');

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

            <div className="flex items-center gap-2 sm:hidden">
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                    Paso {activeIndex + 1} de {total}
                </span>
                {activeIndex >= 0 && (
                    <span className="text-sm font-medium text-foreground">
                        {steps[activeIndex]?.label}
                    </span>
                )}
            </div>
        </div>
    );
});