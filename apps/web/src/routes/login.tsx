import { createFileRoute } from '@tanstack/react-router';
import { safeRedirect } from '../lib/safe-redirect';
import { LoginPage, type LoginSearch } from '../features/core/auth/pages/LoginPage';

export const Route = createFileRoute('/login')({
    validateSearch: (search: Record<string, unknown>): LoginSearch => ({
        redirect: safeRedirect(search.redirect),
    }),
    component: LoginPage,
});
