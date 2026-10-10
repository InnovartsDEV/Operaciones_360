import { AlertTriangle, Info } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useClientCartera } from '../integration/client-cartera';

export function ClientCarteraNotice({ clientId, className }: { clientId: string; className?: string }) {
    const { data } = useClientCartera(clientId);

    if (!clientId || !data) return null;

    if (data.checkFailed) {
        return (
            <p className={`flex items-center gap-1.5 text-xs text-muted-foreground ${className ?? ''}`}>
                <Info className="size-3.5 shrink-0" />
                No se pudo verificar la cartera del cliente en Siesa.
            </p>
        );
    }

    if (!data.hasOverdue) return null;

    return (
        <Alert variant="warning" className={className}>
            <AlertTriangle />
            <AlertDescription>
                Este cliente tiene cartera vencida en Siesa. Puedes continuar, pero conviene validarlo con el
                área comercial.
            </AlertDescription>
        </Alert>
    );
}
