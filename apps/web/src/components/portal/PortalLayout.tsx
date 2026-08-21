import type { ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { LogOut } from 'lucide-react';
import { authClient } from '../../lib/auth-client';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';

export function PortalLayout({
    title,
    width = 'narrow',
    children,
}: {
    title: string;
    width?: 'narrow' | 'wide';
    children: ReactNode;
}) {
    const navigate = useNavigate();
    const container = width === 'wide' ? 'max-w-5xl' : 'max-w-2xl';

    async function handleSignOut() {
        await authClient.signOut();
        await navigate({ to: '/login' });
    }

    return (
        <div className="flex min-h-svh flex-col bg-background">
            <header className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/80">
                <div
                    className={cn(
                        'mx-auto flex w-full items-center justify-between px-4 py-3 sm:px-6',
                        container,
                    )}
                >
                    <div className="flex items-center gap-2.5">
                        <img src="/Logo.png" alt="OPERATIONS 360" className="h-7 w-auto object-contain" />
                        <span className="h-5 w-px bg-border" aria-hidden="true" />
                        <span className="text-sm font-medium text-foreground">{title}</span>
                    </div>
                    <Button variant="ghost" size="icon" onClick={handleSignOut} aria-label="Cerrar sesión">
                        <LogOut className="size-4" />
                    </Button>
                </div>
            </header>
            <main
                className={cn(
                    'mx-auto flex w-full flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10',
                    container,
                )}
            >
                {children}
            </main>
        </div>
    );
}
