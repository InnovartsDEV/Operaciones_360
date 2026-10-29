import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/conductor/')({
    beforeLoad: () => {
        throw redirect({ to: '/conductor/perfil' });
    },
});
