import { del, get, set } from 'idb-keyval';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import type { PersistedClient } from '@tanstack/react-query-persist-client';

export const QUERY_CACHE_STORAGE_KEY = 'ops360-query-cache';

export const queryPersister = createAsyncStoragePersister({
    key: QUERY_CACHE_STORAGE_KEY,
    throttleTime: 1000,
    serialize: (client) => client as unknown as string,
    deserialize: (cached) => cached as unknown as PersistedClient,
    storage: {
        getItem: async (key) => ((await get<PersistedClient>(key)) ?? null) as unknown as string | null,
        setItem: (key, value) => set(key, value),
        removeItem: (key) => del(key),
    },
});

export async function clearPersistedQueries() {
    await queryPersister.removeClient();
}
