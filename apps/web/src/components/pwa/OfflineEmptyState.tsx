import { CloudOff, RefreshCw } from 'lucide-react';
import { Button } from '../ui/button';

export function OfflineEmptyState({
    message = 'No hay datos guardados para esta página.',
    onRetry,
}: {
    message?: string;
    onRetry?: () => void;
}) {
    return (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border py-12 text-center">
            <CloudOff className="size-8 text-muted-foreground" />
            <p className="max-w-sm text-sm text-muted-foreground">{message}</p>
            {onRetry && (
                <Button variant="outline" size="sm" onClick={onRetry}>
                    <RefreshCw />
                    Reintentar
                </Button>
            )}
        </div>
    );
}
