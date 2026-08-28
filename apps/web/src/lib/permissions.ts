import { useMemo } from 'react';
import { queryOptions, useQuery } from '@tanstack/react-query';
import type { Role } from '@repo/shared';
import { apiClient } from './api-client';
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
