import { createAuthClient } from 'better-auth/react';
import { twoFactorClient, usernameClient, adminClient, organizationClient } from 'better-auth/client/plugins';
import { ac, adminRole, memberRole, globalAc, superadminRole, clientRole } from './access-control';

export const authClient = createAuthClient({
    baseURL: import.meta.env.VITE_API_URL,
    basePath: '/api/auth',
    fetchOptions: {
        credentials: 'include',
    },
    plugins: [
        twoFactorClient({
            onTwoFactorRedirect() {
                window.location.href = '/verify-2fa';
            },
        }),
        usernameClient(),
        adminClient({ ac: globalAc, roles: { superadmin: superadminRole, client: clientRole } }),
        organizationClient({
            ac,
            roles: { admin: adminRole, member: memberRole },
            dynamicAccessControl: { enabled: true },
        }),
    ],
});

export const { useSession, signIn, signUp, signOut } = authClient;
