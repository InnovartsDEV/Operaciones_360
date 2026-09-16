import type { ReactNode } from 'react';
import { useNavigate, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { LogOut, Plus } from 'lucide-react';
import { authClient } from '../../lib/auth-client';
import { apiClient } from '../../lib/api-client';
import { cn } from '../../lib/utils';
import { type ClientPortalOrganization } from '../../lib/portal';
import { useApplyBrandingValue } from '../../lib/org-branding';
import { Button } from '../ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '../ui/dropdown-menu';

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

    const { data: organizations } = useQuery({
        queryKey: ['client-portal-organizations'],
        queryFn: () => apiClient.get<ClientPortalOrganization[]>('/api/client-portal/organizations'),
    });

    const branding = organizations?.length === 1 ? organizations[0].branding : null;
    useApplyBrandingValue(branding);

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
                        <img
                            src={branding?.logoUrl || '/Logo-bioger.webp'}
                            alt={
                                organizations?.length === 1
                                    ? organizations[0].organizationName
                                    : 'BIOGER 360'
                            }
                            className="h-7 w-auto object-contain"
                        />
                        <span className="h-5 w-px bg-border" aria-hidden="true" />
                        <span className="text-sm font-medium text-foreground">{title}</span>
                    </div>
                    <div className="flex items-center gap-2">
                        {!!organizations?.length && organizations.length === 1 && (
                            <Button asChild size="sm">
                                <Link
                                    to="/solicitud/$orgSlug"
                                    params={{ orgSlug: organizations[0].organizationSlug }}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    <Plus />
                                    Nueva solicitud
                                </Link>
                            </Button>
                        )}
                        {!!organizations?.length && organizations.length > 1 && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button size="sm">
                                        <Plus />
                                        Nueva solicitud
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    {organizations.map((org) => (
                                        <DropdownMenuItem
                                            key={org.organizationId}
                                            onSelect={() =>
                                                window.open(`/solicitud/${org.organizationSlug}`, '_blank', 'noreferrer')
                                            }
                                        >
                                            {org.organizationName}
                                        </DropdownMenuItem>
                                    ))}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                        <Button variant="ghost" size="icon" onClick={handleSignOut} aria-label="Cerrar sesión">
                            <LogOut className="size-4" />
                        </Button>
                    </div>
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
