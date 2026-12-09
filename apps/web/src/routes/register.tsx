import { createFileRoute } from '@tanstack/react-router';
import { safeRedirect } from '../lib/safe-redirect';
import { RegisterPage, type RegisterSearch } from '../features/core/auth/pages/RegisterPage';

export const Route = createFileRoute('/register')({
    validateSearch: (search: Record<string, unknown>): RegisterSearch => ({
        redirect: safeRedirect(search.redirect),
    }),
    component: RegisterPage,
});
