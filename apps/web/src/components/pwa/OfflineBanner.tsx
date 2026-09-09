import { CloudOff, RefreshCw } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/use-online-status';
import { usePendingMutationCount } from '../../hooks/use-pending-mutations';
import { cn } from '../../lib/utils';

function plural(count: number, singular: string, pluralForm: string) {
    return count === 1 ? singular : pluralForm;
}

export function OfflineBanner() {
    const online = useOnlineStatus();
    const pending = usePendingMutationCount();
    if (online && pending === 0) return null;

    return (
        <div
            role="status"
            className={cn(
                'flex items-center gap-2 rounded-lg border px-3 py-2 text-sm text-foreground',
                online ? 'border-primary/30 bg-primary/5' : 'border-amber-500/40 bg-amber-500/10',
            )}
        >
            {online ? (
                <RefreshCw className="size-4 animate-spin text-primary" />
            ) : (
                <CloudOff className="size-4 text-amber-600" />
            )}
            <span className="flex-1">
                {online
                    ? `Sincronizando ${pending} ${plural(pending, 'cambio pendiente', 'cambios pendientes')}…`
                    : 'Sin conexión. Mostrando datos guardados.'}
                {!online && pending > 0 && (
                    <span className="font-medium">
                        {' '}
                        {pending} {plural(pending, 'cambio se enviará', 'cambios se enviarán')} al reconectar.
                    </span>
                )}
            </span>
        </div>
    );
}
