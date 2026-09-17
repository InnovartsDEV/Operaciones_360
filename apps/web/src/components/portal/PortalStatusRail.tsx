import type { WasteRequest } from '@repo/shared';
import { RAIL_STEPS, railStepIndex } from '../../lib/portal';
import { cn } from '../../lib/utils';

export function PortalStatusRail({ wasteRequest }: { wasteRequest: WasteRequest }) {
    const current = railStepIndex(wasteRequest);

    return (
        <div className="flex items-start">
            {RAIL_STEPS.map((step, index) => (
                <div key={step.status} className="flex flex-1 flex-col items-center gap-1.5">
                    <div className="flex h-3 w-full items-center">
                        <span
                            className={cn(
                                'h-0.5 flex-1 rounded-full',
                                index === 0
                                    ? 'bg-transparent'
                                    : index <= current
                                      ? 'bg-primary/45'
                                      : 'bg-border',
                            )}
                        />
                        <span
                            className={cn(
                                'shrink-0 rounded-full',
                                index === current
                                    ? 'size-3 bg-primary ring-4 ring-primary/20'
                                    : index < current
                                      ? 'size-2 bg-primary/55'
                                      : 'size-2 bg-border',
                            )}
                        />
                        <span
                            className={cn(
                                'h-0.5 flex-1 rounded-full',
                                index === RAIL_STEPS.length - 1
                                    ? 'bg-transparent'
                                    : index < current
                                      ? 'bg-primary/45'
                                      : 'bg-border',
                            )}
                        />
                    </div>
                    <span
                        className={cn(
                            'text-center text-[11px]',
                            index === current
                                ? 'font-medium text-foreground'
                                : 'text-muted-foreground',
                        )}
                    >
                        {step.label}
                    </span>
                </div>
            ))}
        </div>
    );
}
