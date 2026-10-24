import { createRootRouteWithContext, Outlet } from '@tanstack/react-router';
import type { QueryClient } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { TooltipProvider } from '../components/ui/tooltip';
import { Toaster } from '../components/ui/sonner';
import { PwaUpdatePrompt } from '../components/pwa/PwaUpdatePrompt';

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
    component: RootComponent,
});

function RootComponent() {
    return (
        <MotionConfig reducedMotion="user">
        <TooltipProvider delayDuration={200}>
            <Outlet />
            <Toaster position="top-right" />
            <Toaster
                id="notifications"
                position="top-center"
                offset={64}
                duration={8000}
                closeButton
            />
            <PwaUpdatePrompt />
        </TooltipProvider>
        </MotionConfig>
    );
}
