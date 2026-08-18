import { createRootRouteWithContext, Outlet } from '@tanstack/react-router';
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools';
import type { QueryClient } from '@tanstack/react-query';
import { TooltipProvider } from '../components/ui/tooltip';
import { Toaster } from '../components/ui/sonner';

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
    component: RootComponent,
});

function RootComponent() {
    return (
        <TooltipProvider delayDuration={200}>
            <Outlet />
            <Toaster position="top-right" />
            {import.meta.env.DEV && <TanStackRouterDevtools position="bottom-right" />}
        </TooltipProvider>
    );
}
