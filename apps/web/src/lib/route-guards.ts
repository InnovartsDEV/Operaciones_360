import { redirect } from '@tanstack/react-router';
import type { QueryClient } from '@tanstack/react-query';
import { sessionQueryOptions } from './session';
import { isOfflineError } from './api-client';
import { isBrowserOffline } from './offline';
import { externalHomePath, isClient, isDriver, isOrgAdmin, isSuperAdmin } from './roles';
import {
    activeMemberQueryOptions,
    organizationModulesQueryOptions,
    resolvePermissions,
    rolesQueryOptions,
} from './permissions';

function isNetworkFailure(error: unknown) {
    return isOfflineError(error) || error instanceof TypeError || isBrowserOffline();
}

async function loadOrOffline<T>(load: () => Promise<T>, hasCache?: () => boolean): Promise<T> {
    if (isBrowserOffline() && hasCache && !hasCache()) {
        throw redirect({ to: '/offline' });
    }
    try {
        return await load();
    } catch (error) {
        if (isNetworkFailure(error)) throw redirect({ to: '/offline' });
        throw error;
    }
}

export async function requireSession(queryClient: QueryClient, returnTo?: string) {
    const sessionOptions = sessionQueryOptions();
    const session = await loadOrOffline(
        () => queryClient.ensureQueryData(sessionOptions),
        () => queryClient.getQueryData(sessionOptions.queryKey) !== undefined,
    );
    if (!session) {
        throw redirect({ to: '/login', search: returnTo ? { redirect: returnTo } : {} });
    }
    return session;
}

export async function requireStaffSession(queryClient: QueryClient) {
    const session = await requireSession(queryClient);
    const externalHome = externalHomePath(session.user.role);
    if (externalHome) {
        throw redirect({ to: externalHome });
    }
    return session;
}

export async function requireSuperAdmin(queryClient: QueryClient) {
    const session = await requireStaffSession(queryClient);
    if (!isSuperAdmin(session.user.role)) {
        throw redirect({ to: '/organizations' });
    }
    return session;
}

export async function requireSuperAdminOrOrgAdmin(queryClient: QueryClient) {
    const session = await requireStaffSession(queryClient);
    if (isSuperAdmin(session.user.role)) return session;
    const organizationId = session.session.activeOrganizationId;
    if (!organizationId) throw redirect({ to: '/organizations' });
    const activeMemberOptions = activeMemberQueryOptions(organizationId, session.user.id);
    const activeMember = await loadOrOffline(
        () => queryClient.ensureQueryData(activeMemberOptions),
        () => queryClient.getQueryData(activeMemberOptions.queryKey) !== undefined,
    );
    if (!isOrgAdmin(activeMember?.role)) throw redirect({ to: '/organizations' });
    return session;
}

export async function requireClientSession(queryClient: QueryClient, returnTo?: string) {
    const session = await requireSession(queryClient, returnTo);
    if (!isClient(session.user.role)) {
        throw redirect({ to: externalHomePath(session.user.role) ?? '/organizations' });
    }
    return session;
}

export async function requireDriverSession(queryClient: QueryClient) {
    const session = await requireSession(queryClient);
    if (!isDriver(session.user.role)) {
        throw redirect({ to: externalHomePath(session.user.role) ?? '/organizations' });
    }
    return session;
}

export async function requireActiveOrganization(queryClient: QueryClient) {
    const session = await requireStaffSession(queryClient);
    if (!session.session.activeOrganizationId) {
        throw redirect({ to: '/organizations' });
    }
    return session;
}

export async function requirePermission(
    queryClient: QueryClient,
    resource: string | string[],
    action?: string,
) {
    const session = await requireActiveOrganization(queryClient);
    const organizationId = session.session.activeOrganizationId ?? undefined;
    const rolesOptions = rolesQueryOptions(organizationId);
    const activeMemberOptions = activeMemberQueryOptions(organizationId, session.user.id);
    const modulesOptions = organizationModulesQueryOptions(organizationId);
    const [roles, activeMember, modules] = await loadOrOffline(
        () =>
            Promise.all([
                queryClient.ensureQueryData(rolesOptions),
                queryClient.ensureQueryData(activeMemberOptions),
                queryClient.ensureQueryData(modulesOptions),
            ]),
        () =>
            queryClient.getQueryData(rolesOptions.queryKey) !== undefined &&
            queryClient.getQueryData(activeMemberOptions.queryKey) !== undefined &&
            queryClient.getQueryData(modulesOptions.queryKey) !== undefined,
    );
    const granted = resolvePermissions(roles, activeMember?.role, modules.modules);
    const resources = Array.isArray(resource) ? resource : [resource];
    const hasAccess = resources.some((r) =>
        action ? granted.has(`${r}:${action}`) : [...granted].some((key) => key.startsWith(`${r}:`)),
    );
    if (!hasAccess) {
        throw redirect({ to: '/organizations' });
    }
    return session;
}
