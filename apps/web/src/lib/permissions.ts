import { useMemo } from 'react';
import { queryOptions, useQuery } from '@tanstack/react-query';
import type { OrganizationModuleCode, OrganizationModules, Role } from '@repo/shared';
import { filterGrantedByModules, resolveGrantedPermissions } from '@repo/shared';
import { apiClient } from './api-client';
import { STALE } from './query-config';
import { authClient } from './auth-client';
import { isSuperAdmin } from './roles';

export function rolesQueryKey(organizationId: string | undefined) {
    return ['roles', organizationId] as const;
}

export function activeMemberQueryKey(organizationId: string | undefined, userId: string | undefined) {
    return ['active-member', organizationId, userId] as const;
}

export function organizationModulesQueryKey(organizationId: string | undefined) {
    return ['organization-modules', organizationId] as const;
}

export function organizationModulesQueryOptions(organizationId: string | undefined) {
    return queryOptions({
        queryKey: organizationModulesQueryKey(organizationId),
        queryFn: async () => await apiClient.get<OrganizationModules>('/api/organization/modules'),
        staleTime: STALE.session,
    });
}

export function rolesQueryOptions(organizationId: string | undefined) {
    return queryOptions({
        queryKey: rolesQueryKey(organizationId),
        queryFn: () => apiClient.get<Role[]>('/api/roles'),
        staleTime: STALE.session,
    });
}

export function activeMemberQueryOptions(organizationId: string | undefined, userId: string | undefined) {
    return queryOptions({
        queryKey: activeMemberQueryKey(organizationId, userId),
        queryFn: async () => {
            const { data, error } = await authClient.organization.getActiveMember();
            if (error) throw error;
            return data;
        },
        staleTime: STALE.session,
    });
}

export function resolvePermissions(
    roles: Role[] | undefined,
    memberRole: string | undefined | null,
    modules: readonly OrganizationModuleCode[] | undefined,
) {
    if (!roles || !modules) return new Set<string>();
    return filterGrantedByModules(resolveGrantedPermissions(roles, memberRole), modules);
}

export function useHasModule(module: OrganizationModuleCode, enabled = true) {
    const { data: activeOrganization } = authClient.useActiveOrganization();
    const organizationId = activeOrganization?.id;
    const modules = useQuery({
        ...organizationModulesQueryOptions(organizationId),
        enabled: enabled && !!organizationId,
    });
    return enabled && (modules.data?.modules.includes(module) ?? false);
}

export function usePermissions() {
    const { data: session } = authClient.useSession();
    const { data: activeOrganization } = authClient.useActiveOrganization();
    const organizationId = activeOrganization?.id;
    const userId = session?.user.id;

    const rolesQuery = useQuery({ ...rolesQueryOptions(organizationId), enabled: !!organizationId });
    const activeMemberQuery = useQuery({
        ...activeMemberQueryOptions(organizationId, userId),
        enabled: !!organizationId && !!userId,
    });
    const modulesQuery = useQuery({
        ...organizationModulesQueryOptions(organizationId),
        enabled: !!organizationId,
    });

    const granted = useMemo(
        () => resolvePermissions(rolesQuery.data, activeMemberQuery.data?.role, modulesQuery.data?.modules),
        [rolesQuery.data, activeMemberQuery.data, modulesQuery.data],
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

    function hasModule(module: OrganizationModuleCode) {
        return modulesQuery.data?.modules.includes(module) ?? false;
    }

    return {
        can,
        canAny,
        hasModule,
        siesaEnabled: modulesQuery.data?.siesaEnabled ?? false,
        role: activeMemberQuery.data?.role,
        memberId: activeMemberQuery.data?.id,
        isSuperAdmin: isSuperAdmin(session?.user.role),
        isPending: rolesQuery.isPending || activeMemberQuery.isPending || modulesQuery.isPending,
    };
}
