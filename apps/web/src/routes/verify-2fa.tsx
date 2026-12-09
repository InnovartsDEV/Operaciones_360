import { createFileRoute } from '@tanstack/react-router';
import { VerifyTwoFactorPage } from '../features/core/auth/pages/VerifyTwoFactorPage';

export const Route = createFileRoute('/verify-2fa')({
    component: VerifyTwoFactorPage,
});
