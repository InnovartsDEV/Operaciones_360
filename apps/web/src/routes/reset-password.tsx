import { createFileRoute } from '@tanstack/react-router';
import { ResetPasswordPage, type ResetPasswordSearch } from '../features/core/auth/pages/ResetPasswordPage';

export const Route = createFileRoute('/reset-password')({
    validateSearch: (search: Record<string, unknown>): ResetPasswordSearch => ({
        token: typeof search.token === 'string' ? search.token : undefined,
        error: typeof search.error === 'string' ? search.error : undefined,
    }),
    component: ResetPasswordPage,
});
