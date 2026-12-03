import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/waste-requests_/$')({
    beforeLoad: ({ location }) => {
        throw redirect({ href: location.href.replace('/waste-requests', '/orders'), replace: true });
    },
});
