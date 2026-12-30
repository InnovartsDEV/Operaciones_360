import type { QueryClient } from '@tanstack/react-query';
import type { AnyRouter } from '@tanstack/react-router';
import { apiClient } from './api-client';
import { authClient } from './auth-client';
import { clearPersistedQueryData } from './query-persister';
import { sessionQueryKey, sessionQueryOptions } from './session';
import {
    activeMemberQueryOptions,
    organizationModulesQueryOptions,
    resolvePermissions,
    rolesQueryOptions,
} from './permissions';
import { NAV_GROUPS } from './nav-links';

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
    await queryClient.cancelQueries();
    queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'session' });
    queryClient.removeQueries({ queryKey: sessionQueryKey });
    void clearPersistedQueryData().catch(() => undefined);
    await Promise.all([
        queryClient.fetchQuery(sessionQueryOptions()),
        router.invalidate(),
    ]);
}

const FLAT_NAV_LINKS = NAV_GROUPS.flatMap((group) => group.items).filter((link) => link.resource);

/**
 * A dónde mandar a un usuario recién logueado que no es cliente. Si pertenece a
 * una sola organización, la activa y lo lleva directo a /clients (o a la
 * primera vista del sidebar para la que tenga permiso). Si no, a /organizations
 * para que elija.
 */
export async function resetUserScopedCache(queryClient: QueryClient) {
    queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'session' });
    await clearPersistedQueryData().catch(() => undefined);
}

export async function resolvePostLoginPath(queryClient: QueryClient): Promise<string> {
    const { data: organizations } = await authClient.organization.list();
    if (organizations?.length !== 1) return '/organizations';

    const organizationId = organizations[0].id;
    const { error } = await authClient.organization.setActive({ organizationId });
    if (error) return '/organizations';

    return homePathForOrganization(queryClient, organizationId, false);
}

export async function resolveHomePath(
    queryClient: QueryClient,
    activeOrganizationId: string | null | undefined,
): Promise<string> {
    if (!activeOrganizationId) return resolvePostLoginPath(queryClient);
    try {
        return await homePathForOrganization(queryClient, activeOrganizationId, true);
    } catch {
        return '/organizations';
    }
}

async function homePathForOrganization(
    queryClient: QueryClient,
    organizationId: string,
    preferCache: boolean,
): Promise<string> {
    const session = await queryClient.ensureQueryData(sessionQueryOptions());
    const rolesOptions = rolesQueryOptions(organizationId);
    const memberOptions = activeMemberQueryOptions(organizationId, session?.user.id);
    const modulesOptions = organizationModulesQueryOptions(organizationId);
    const [roles, activeMember, modules] = await Promise.all(
        preferCache
            ? [
                  queryClient.ensureQueryData(rolesOptions),
                  queryClient.ensureQueryData(memberOptions),
                  queryClient.ensureQueryData(modulesOptions),
              ]
            : [
                  queryClient.fetchQuery(rolesOptions),
                  queryClient.fetchQuery(memberOptions),
                  queryClient.fetchQuery(modulesOptions),
              ],
    );
    const granted = resolvePermissions(roles, activeMember?.role, modules.modules);

    const hasResource = (resource: string) => [...granted].some((key) => key.startsWith(`${resource}:`));

    if (hasResource('client')) return '/clients';

    const firstAllowed = FLAT_NAV_LINKS.find((link) => {
        const resources = Array.isArray(link.resource) ? link.resource : [link.resource!];
        return resources.some((resource) =>
            link.action ? granted.has(`${resource}:${link.action}`) : hasResource(resource),
        );
    });
    return firstAllowed?.to ?? '/organizations';
}
