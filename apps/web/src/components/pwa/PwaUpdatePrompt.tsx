import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { toast } from 'sonner';

const UPDATE_TOAST_ID = 'pwa-update';

export function PwaUpdatePrompt() {
    const {
        needRefresh: [needRefresh, setNeedRefresh],
        updateServiceWorker,
    } = useRegisterSW({
        onRegisteredSW(_url, registration) {
            if (!registration) return;
            setInterval(() => void registration.update(), 60 * 60 * 1000);
        },
    });

    useEffect(() => {
        if (!needRefresh) return;
        toast.info('Nueva versión disponible', {
            id: UPDATE_TOAST_ID,
            duration: Infinity,
            description: 'Actualiza para obtener las últimas mejoras.',
            action: { label: 'Actualizar', onClick: () => void updateServiceWorker(true) },
            cancel: { label: 'Luego', onClick: () => setNeedRefresh(false) },
        });
        return () => {
            toast.dismiss(UPDATE_TOAST_ID);
        };
    }, [needRefresh, setNeedRefresh, updateServiceWorker]);

    return null;
}
