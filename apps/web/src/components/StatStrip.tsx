export type Stat = { value: number | string; label: string };

export function StatStrip({ stats }: { stats: Stat[] }) {
    return (
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:flex">
            {stats.map((stat) => (
                <div key={stat.label} className="bg-background px-4 py-3 sm:flex-1">
                    <div className="text-xl font-semibold text-foreground">{stat.value}</div>
                    <div className="mt-0.5 text-xs text-muted-foreground">{stat.label}</div>
                </div>
            ))}
        </div>
    );
}
