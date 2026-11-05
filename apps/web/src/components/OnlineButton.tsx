import type { ComponentProps } from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/use-online-status';
import { Button } from './ui/button';

export const OFFLINE_ACTION_HINT = 'Necesitas conexión a internet para esta acción.';

export function OnlineButton({ disabled, children, title, ...props }: ComponentProps<typeof Button>) {
    const online = useOnlineStatus();
    if (online) {
        return (
            <Button disabled={disabled} title={title} {...props}>
                {children}
            </Button>
        );
    }
    return (
        <Button disabled title={OFFLINE_ACTION_HINT} {...props}>
            <WifiOff aria-hidden="true" />
            Sin conexión
        </Button>
    );
}
