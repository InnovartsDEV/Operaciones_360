import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/waste-types')({
    beforeLoad: () => {
        throw redirect({ to: '/items', replace: true });
    },
});
