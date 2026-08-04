import type { QueryClient } from '@tanstack/react-query';
import type { AnyRouter } from '@tanstack/react-router';
import { apiClient } from './api-client';
import { authClient } from './auth-client';
import { sessionQueryKey } from './session';

export async function switchOrganization(
    queryClient: QueryClient,
    router: AnyRouter,
    { organizationId, support = false }: { organizationId: string; support?: boolean },
) {
    if (support) {
        await apiClient.post(`/api/admin/organizations/${organizationId}/access`);
    }
    const { error } = await authClient.organization.setActive({ organizationId });
    if (error) throw error;
    queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'session' });
    await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
    await router.invalidate();
}
