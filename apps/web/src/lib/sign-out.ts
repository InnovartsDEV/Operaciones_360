import { authClient } from './auth-client';
import { queryClient } from './query-client';
import { clearPersistedQueries } from './query-persister';

export async function signOutAndReload() {
    try {
        await authClient.signOut();
    } finally {
        queryClient.clear();
        await clearPersistedQueries().catch(() => undefined);
        window.location.replace('/login');
    }
}
