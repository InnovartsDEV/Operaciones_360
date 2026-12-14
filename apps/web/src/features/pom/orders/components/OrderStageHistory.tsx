import { formatDateTime } from '@/lib/date-time';
import { Skeleton } from '../../../../components/ui/skeleton';
import { useOrderHistory } from '../api/workflow';

const TRIGGER_LABEL = { MANUAL: 'Usuario', CLIENT: 'Cliente', SYSTEM: 'Sistema' } as const;

export function OrderStageHistory({ orderId }: { orderId: string }) {
    const { data, isLoading } = useOrderHistory(orderId);
    if (isLoading) return <Skeleton className="h-20 w-full" />;
    if (!data || data.length === 0) {
        return <p className="text-sm text-muted-foreground">Sin cambios de etapa registrados.</p>;
    }
    return (
        <ol className="flex flex-col">
            {data.map((entry, index) => (
                <li key={entry.id} className="relative flex gap-3 pb-4 last:pb-0">
                    {index < data.length - 1 && (
                        <span aria-hidden className="absolute top-3 left-[5px] h-full w-px bg-border" />
                    )}
                    <span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full border border-foreground/40 bg-background" />
                    <div className="flex min-w-0 flex-col gap-0.5 text-sm">
                        <span className="text-foreground">
                            {entry.from ? (
                                <>
                                    {entry.from.name} <span className="text-muted-foreground">→</span> {entry.to.name}
                                </>
                            ) : (
                                <>Registrada en {entry.to.name}</>
                            )}
                        </span>
                        <span className="text-xs text-muted-foreground">
                            {formatDateTime(entry.changedAt, { dateStyle: 'medium', timeStyle: 'short' })}
                            {' · '}
                            {entry.changedByName ?? (entry.trigger ? TRIGGER_LABEL[entry.trigger] : 'Sistema')}
                            {entry.actionLabel ? ` · ${entry.actionLabel}` : ''}
                        </span>
                        {entry.reason && <span className="text-xs text-foreground/80">{entry.reason}</span>}
                    </div>
                </li>
            ))}
        </ol>
    );
}
