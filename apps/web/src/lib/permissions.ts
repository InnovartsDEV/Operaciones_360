import { useMemo } from 'react';
import { queryOptions, useQuery } from '@tanstack/react-query';
import type { Role } from '@repo/shared';
import { apiClient } from './api-client';
import { authClient } from './auth-client';
import { isSuperAdmin } from './roles';

export const rolesQueryKey = ['roles'] as const;
export const activeMemberQueryKey = ['active-member'] as const;

export function rolesQueryOptions() {
    return queryOptions({
        queryKey: rolesQueryKey,
        queryFn: () => apiClient.get<Role[]>('/api/roles'),
    });
}

export function activeMemberQueryOptions() {
    return queryOptions({
        queryKey: activeMemberQueryKey,
        queryFn: async () => {
            const { data, error } = await authClient.organization.getActiveMember();
            if (error) throw error;
            return data;
        },
    });
}

export function resolvePermissions(roles: Role[] | undefined, memberRole: string | undefined | null) {
    const granted = new Set<string>();
    if (!roles || !memberRole) return granted;
    const roleNames = memberRole.split(',');
    for (const role of roles) {
        if (!roleNames.includes(role.name)) continue;
        for (const [resource, actions] of Object.entries(role.permission ?? {})) {
            for (const action of actions) granted.add(`${resource}:${action}`);
        }
    }
    return granted;
}

export function usePermissions() {
    const { data: session } = authClient.useSession();
    const { data: activeOrganization } = authClient.useActiveOrganization();
    const organizationId = activeOrganization?.id;

    const rolesQuery = useQuery({ ...rolesQueryOptions(), enabled: !!organizationId });
    const activeMemberQuery = useQuery({ ...activeMemberQueryOptions(), enabled: !!organizationId });

    const granted = useMemo(
        () => resolvePermissions(rolesQuery.data, activeMemberQuery.data?.role),
        [rolesQuery.data, activeMemberQuery.data],
    );

    function can(resource: string, action: string) {
        return granted.has(`${resource}:${action}`);
    }

    function canAny(resource: string) {
        for (const key of granted) {
            if (key.startsWith(`${resource}:`)) return true;
        }
        return false;
    }

    return {
        can,
        canAny,
        role: activeMemberQuery.data?.role,
        isSuperAdmin: isSuperAdmin(session?.user.role),
        isPending: rolesQuery.isPending || activeMemberQuery.isPending,
    };
}
