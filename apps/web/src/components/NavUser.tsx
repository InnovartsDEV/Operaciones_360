import { Link, useNavigate } from '@tanstack/react-router';
import { ChevronsUpDown, Lock, LogOut } from 'lucide-react';
import { authClient } from '../lib/auth-client';
import { queryClient } from '../lib/query-client';
import { clearPersistedQueries } from '../lib/query-persister';
import { Avatar, AvatarFallback } from './ui/avatar';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from './ui/sidebar';

function initials(name: string | undefined, email: string | undefined) {
    const source = name?.trim() || email || '';
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
    return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

export function NavUser() {
    const { isMobile } = useSidebar();
    const navigate = useNavigate();
    const { data: session } = authClient.useSession();

    async function handleSignOut() {
        await authClient.signOut();
        queryClient.clear();
        await clearPersistedQueries();
        await navigate({ to: '/login' });
    }

    return (
        <SidebarMenu>
            <SidebarMenuItem>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <SidebarMenuButton size="lg">
                            <Avatar className="size-8 rounded-lg">
                                <AvatarFallback className="rounded-lg">
                                    {initials(session?.user.name, session?.user.email)}
                                </AvatarFallback>
                            </Avatar>
                            <div className="flex min-w-0 flex-col">
                                <span className="truncate text-sm font-medium text-foreground">
                                    {session?.user.name ?? session?.user.email}
                                </span>
                                {session?.user.name && (
                                    <span className="truncate text-xs text-muted-foreground">
                                        {session.user.email}
                                    </span>
                                )}
                            </div>
                            <ChevronsUpDown className="ml-auto" />
                        </SidebarMenuButton>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                        className="w-(--radix-dropdown-menu-trigger-width) min-w-56"
                        align="end"
                        side={isMobile ? 'bottom' : 'right'}
                    >
                        <DropdownMenuLabel className="truncate text-xs text-muted-foreground">
                            {session?.user.email}
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem asChild>
                            <Link to="/settings/security">
                                <Lock />
                                Seguridad
                            </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={handleSignOut}>
                            <LogOut />
                            Cerrar sesión
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </SidebarMenuItem>
        </SidebarMenu>
    );
}
