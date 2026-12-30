import type { ReactNode } from 'react';

export type Stat = { value: number | string; label: string; icon?: ReactNode };

export function StatStrip({ stats }: { stats: Stat[] }) {
    return (
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:flex">
            {stats.map((stat) => (
                <div key={stat.label} className="bg-background px-4 py-3 sm:flex-1">
                    <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                        {stat.icon && (
                            <span className="text-primary" aria-hidden="true">
                                {stat.icon}
                            </span>
                        )}
                        <span>{stat.label}</span>
                    </div>
                    <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                        {stat.value}
                    </div>
                </div>
            ))}
        </div>
    );
}
