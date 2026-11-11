import { del, get, set } from 'idb-keyval';
import { queryOptions } from '@tanstack/react-query';

const STORAGE_KEY = 'driver-failed-actions';

export type DriverFailedAction = {
    id: string;
    mutationKey: readonly unknown[];
    variables: unknown;
    label: string;
    occurredAt: string | null;
    message: string;
    failedAt: string;
};

export const driverFailedActionsKey = ['driver-failed-actions'] as const;

let queue: Promise<unknown> = Promise.resolve();

function mutate(update: (list: DriverFailedAction[]) => DriverFailedAction[]) {
    const next = queue.then(async () => {
        const list = (await get<DriverFailedAction[]>(STORAGE_KEY)) ?? [];
        await set(STORAGE_KEY, update(list));
    });
    queue = next.catch(() => undefined);
    return next;
}

export async function listDriverFailedActions(): Promise<DriverFailedAction[]> {
    return (await get<DriverFailedAction[]>(STORAGE_KEY)) ?? [];
}

export function addDriverFailedAction(entry: Omit<DriverFailedAction, 'id' | 'failedAt'>) {
    return mutate((list) => [
        ...list,
        { ...entry, id: crypto.randomUUID(), failedAt: new Date().toISOString() },
    ]);
}

export function removeDriverFailedAction(id: string) {
    return mutate((list) => list.filter((entry) => entry.id !== id));
}

export function clearDriverFailedActions() {
    return del(STORAGE_KEY);
}

export const driverFailedActionsQueryOptions = () =>
    queryOptions({
        queryKey: driverFailedActionsKey,
        queryFn: listDriverFailedActions,
        networkMode: 'always',
        staleTime: Infinity,
    });
