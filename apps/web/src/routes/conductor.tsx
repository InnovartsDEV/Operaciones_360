import { createFileRoute } from '@tanstack/react-router';
import { requireDriverSession } from '../lib/route-guards';
import { DriverShell } from '../features/tms/driver-portal/pages/DriverShell';

export const Route = createFileRoute('/conductor')({
    beforeLoad: async ({ context }) => {
        await requireDriverSession(context.queryClient);
    },
    component: DriverShell,
});
