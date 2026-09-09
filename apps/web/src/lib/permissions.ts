import { useMemo } from 'react';
import { queryOptions, useQuery } from '@tanstack/react-query';
import type { Role } from '@repo/shared';
import { resolveGrantedPermissions } from '@repo/shared';
import { apiClient } from './api-client';
import { STALE } from './query-config';
import { authClient } from './auth-client';
import { isSuperAdmin } from './roles';

export function rolesQueryKey(organizationId: string | undefined) {
    return ['roles', organizationId] as const;
}

export function activeMemberQueryKey(organizationId: string | undefined) {
    return ['active-member', organizationId] as const;
}

export function rolesQueryOptions(organizationId: string | undefined) {
    return queryOptions({
        queryKey: rolesQueryKey(organizationId),
        queryFn: () => apiClient.get<Role[]>('/api/roles'),
        staleTime: STALE.session,
    });
}

export function activeMemberQueryOptions(organizationId: string | undefined) {
    return queryOptions({
        queryKey: activeMemberQueryKey(organizationId),
        queryFn: async () => {
            const { data, error } = await authClient.organization.getActiveMember();
            if (error) throw error;
            return data;
        },
        staleTime: STALE.session,
    });
}

export function resolvePermissions(roles: Role[] | undefined, memberRole: string | undefined | null) {
    if (!roles) return new Set<string>();
    return resolveGrantedPermissions(roles, memberRole);
}

export function usePermissions() {
    const { data: session } = authClient.useSession();
    const { data: activeOrganization } = authClient.useActiveOrganization();
    const organizationId = activeOrganization?.id;

    const rolesQuery = useQuery({ ...rolesQueryOptions(organizationId), enabled: !!organizationId });
    const activeMemberQuery = useQuery({
        ...activeMemberQueryOptions(organizationId),
        enabled: !!organizationId,
    });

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
        memberId: activeMemberQuery.data?.id,
        isSuperAdmin: isSuperAdmin(session?.user.role),
        isPending: rolesQuery.isPending || activeMemberQuery.isPending,
    };
}
