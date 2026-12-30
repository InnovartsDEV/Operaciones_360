import type { ReactNode } from 'react';

export type StatTone = 'sky' | 'emerald' | 'violet' | 'amber' | 'rose' | 'orange' | 'teal' | 'indigo' | 'cyan';

export type Stat = { value: number | string; label: string; icon?: ReactNode; tone?: StatTone };

const STAT_TONE_CLASS: Record<StatTone, string> = {
    sky: 'text-sky-600 dark:text-sky-400',
    emerald: 'text-emerald-600 dark:text-emerald-400',
    violet: 'text-violet-600 dark:text-violet-400',
    amber: 'text-amber-600 dark:text-amber-400',
    rose: 'text-rose-600 dark:text-rose-400',
    orange: 'text-orange-600 dark:text-orange-400',
    teal: 'text-teal-600 dark:text-teal-400',
    indigo: 'text-indigo-600 dark:text-indigo-400',
    cyan: 'text-cyan-600 dark:text-cyan-400',
};

const DEFAULT_TONES: StatTone[] = ['sky', 'emerald', 'violet', 'amber', 'rose', 'orange', 'teal', 'indigo', 'cyan'];

export function StatStrip({ stats }: { stats: Stat[] }) {
    return (
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:flex">
            {stats.map((stat, index) => (
                <div key={stat.label} className="bg-background px-4 py-3 sm:flex-1">
                    <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                        {stat.icon && (
                            <span
                                className={STAT_TONE_CLASS[stat.tone ?? DEFAULT_TONES[index % DEFAULT_TONES.length]]}
                                aria-hidden="true"
                            >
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
