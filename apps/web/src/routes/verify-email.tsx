import { createFileRoute } from '@tanstack/react-router';
import { safeRedirect } from '../lib/safe-redirect';
import { VerifyEmailPage, type VerifyEmailSearch } from '../features/core/auth/pages/VerifyEmailPage';

export const Route = createFileRoute('/verify-email')({
    validateSearch: (search: Record<string, unknown>): VerifyEmailSearch => ({
        email: typeof search.email === 'string' ? search.email : undefined,
        redirect: safeRedirect(search.redirect),
    }),
    component: VerifyEmailPage,
});
