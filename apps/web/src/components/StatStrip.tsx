export type Stat = { value: number | string; label: string };

export function StatStrip({ stats }: { stats: Stat[] }) {
    return (
        <div className="flex divide-x divide-border rounded-lg border border-border">
            {stats.map((stat) => (
                <div key={stat.label} className="flex-1 px-4 py-3">
                    <div className="text-xl font-semibold text-foreground">{stat.value}</div>
                    <div className="mt-0.5 text-xs text-muted-foreground">{stat.label}</div>
                </div>
            ))}
        </div>
    );
}
