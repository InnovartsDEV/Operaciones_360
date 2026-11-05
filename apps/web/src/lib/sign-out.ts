import { authClient } from './auth-client';
import { queryClient } from './query-client';
import { clearPersistedQueries } from './query-persister';
import { clearDriverFailedActions, listDriverFailedActions } from './driver-failed-actions';

async function unsyncedActionCount() {
    const pending = queryClient
        .getMutationCache()
        .getAll()
        .filter((mutation) => mutation.state.status === 'pending').length;
    const failed = await listDriverFailedActions()
        .then((list) => list.length)
        .catch(() => 0);
    return pending + failed;
}

export async function signOutAndReload() {
    const unsynced = await unsyncedActionCount();
    if (
        unsynced > 0 &&
        !window.confirm(
            `Tienes ${unsynced} ${unsynced === 1 ? 'acción' : 'acciones'} sin sincronizar en este dispositivo. Si cierras sesión se perderán. ¿Cerrar sesión de todas formas?`,
        )
    ) {
        return;
    }
    try {
        await authClient.signOut();
    } finally {
        queryClient.clear();
        await clearPersistedQueries().catch(() => undefined);
        await clearDriverFailedActions().catch(() => undefined);
        window.location.replace('/login');
    }
}
