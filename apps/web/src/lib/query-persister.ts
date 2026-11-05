import { del, get, set } from 'idb-keyval';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client';
import { QUERY_CACHE_MAX_AGE } from './offline';

export const QUERY_CACHE_STORAGE_KEY = 'ops360-query-cache';
export const QUERY_CACHE_BUSTER = import.meta.env.VITE_APP_VERSION;

function pausePendingMutations(client: PersistedClient): PersistedClient {
    return {
        ...client,
        clientState: {
            ...client.clientState,
            mutations: client.clientState.mutations.map((mutation) =>
                mutation.state.status === 'pending' && !mutation.state.isPaused
                    ? { ...mutation, state: { ...mutation.state, isPaused: true } }
                    : mutation,
            ),
        },
    };
}

const storagePersister = createAsyncStoragePersister({
    key: QUERY_CACHE_STORAGE_KEY,
    throttleTime: 1000,
    serialize: (client) => pausePendingMutations(client) as unknown as string,
    deserialize: (cached) => cached as unknown as PersistedClient,
    storage: {
        getItem: async (key) => ((await get<PersistedClient>(key)) ?? null) as unknown as string | null,
        setItem: (key, value) => set(key, value),
        removeItem: (key) => del(key),
    },
});

export const queryPersister: Persister = {
    persistClient: storagePersister.persistClient,
    removeClient: storagePersister.removeClient,
    restoreClient: async () => {
        const client = await storagePersister.restoreClient();
        if (!client) return client;
        const outdated =
            client.buster !== QUERY_CACHE_BUSTER || Date.now() - client.timestamp > QUERY_CACHE_MAX_AGE;
        if (!outdated || client.clientState.mutations.length === 0) return client;
        return {
            buster: QUERY_CACHE_BUSTER,
            timestamp: Date.now(),
            clientState: { queries: [], mutations: client.clientState.mutations },
        };
    },
};

export async function clearPersistedQueryData() {
    const client = await get<PersistedClient>(QUERY_CACHE_STORAGE_KEY);
    if (!client || client.clientState.mutations.length === 0) {
        await del(QUERY_CACHE_STORAGE_KEY);
        return;
    }
    await set(QUERY_CACHE_STORAGE_KEY, {
        ...client,
        clientState: { queries: [], mutations: client.clientState.mutations },
    });
}

export async function clearPersistedQueries() {
    await queryPersister.removeClient();
}
