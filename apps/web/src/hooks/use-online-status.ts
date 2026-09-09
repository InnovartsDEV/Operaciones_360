import { useSyncExternalStore } from 'react';
import { onlineManager } from '@tanstack/react-query';

export function useOnlineStatus() {
    return useSyncExternalStore(
        (onChange) => onlineManager.subscribe(onChange),
        () => onlineManager.isOnline(),
        () => true,
    );
}
