import type { ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { LogOut } from 'lucide-react';
import { authClient } from '../lib/auth-client';
import { Button } from './ui/button';

export function PortalLayout({ title, children }: { title: string; children: ReactNode }) {
    const navigate = useNavigate();

    async function handleSignOut() {
        await authClient.signOut();
        await navigate({ to: '/login' });
    }

    return (
        <div className="flex min-h-svh flex-col bg-background">
            <header className="flex items-center justify-between border-b border-border px-4 py-3">
                <div className="flex items-center gap-2">
                    <img src="/Logo.png" alt="OPERATIONS 360" className="h-8 w-auto object-contain" />
                    <span className="text-sm font-medium text-foreground">{title}</span>
                </div>
                <Button variant="ghost" size="icon" onClick={handleSignOut} aria-label="Cerrar sesión">
                    <LogOut className="size-4" />
                </Button>
            </header>
            <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 px-4 py-6">{children}</main>
        </div>
    );
}
