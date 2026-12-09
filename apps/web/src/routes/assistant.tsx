import { createFileRoute } from '@tanstack/react-router';
import { requireSuperAdmin } from '../lib/route-guards';
import { AssistantPage } from '../features/core/assistant/pages/AssistantPage';

export const Route = createFileRoute('/assistant')({
    beforeLoad: async ({ context }) => {
        await requireSuperAdmin(context.queryClient);
    },
    component: AssistantPage,
});
