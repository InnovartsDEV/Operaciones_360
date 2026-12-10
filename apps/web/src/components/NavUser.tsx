import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { ChevronsUpDown, Lock, LogOut } from 'lucide-react';
import { authClient } from '../lib/auth-client';
import { signOutAndReload } from '../lib/sign-out';
import { UserBlobatar } from './UserBlobatar';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from './ui/sidebar';

const DEFAULT_MENU_ITEMS = (
    <DropdownMenuItem asChild>
        <Link to="/settings/security">
            <Lock />
            Seguridad
        </Link>
    </DropdownMenuItem>
);

type NavUserProps = {
    menuItems?: ReactNode;
};

export function NavUser({ menuItems = DEFAULT_MENU_ITEMS }: NavUserProps) {
    const { isMobile } = useSidebar();
    const { data: session } = authClient.useSession();
    const user = session?.user;
    const displayName = user?.name?.trim() || user?.username || user?.email;
    const avatarSeed = user?.name?.trim() || user?.username;

    return (
        <SidebarMenu>
            <SidebarMenuItem>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <SidebarMenuButton size="lg">
                            <UserBlobatar
                                seed={avatarSeed}
                                label={displayName}
                                className="group-data-[collapsible=icon]:size-8!"
                            />
                            <div className="flex min-w-0 flex-col group-data-[collapsible=icon]:hidden">
                                <span className="truncate text-sm font-medium text-foreground">
                                    {displayName}
                                </span>
                                {session?.user.name && (
                                    <span className="truncate text-xs text-muted-foreground">
                                        {session.user.email}
                                    </span>
                                )}
                            </div>
                            <ChevronsUpDown className="ml-auto group-data-[collapsible=icon]:hidden" />
                        </SidebarMenuButton>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                        className="w-(--radix-dropdown-menu-trigger-width) min-w-56"
                        align="end"
                        side={isMobile ? 'bottom' : 'right'}
                    >
                        <DropdownMenuLabel className="flex items-center gap-3 font-normal">
                            <UserBlobatar seed={avatarSeed} label={displayName} className="size-14!" />
                            <div className="flex min-w-0 flex-col">
                                <span className="truncate text-sm font-medium text-foreground">
                                    {displayName}
                                </span>
                                <span className="truncate text-xs text-muted-foreground">
                                    {session?.user.email}
                                </span>
                            </div>
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {menuItems}
                        <DropdownMenuItem onSelect={signOutAndReload}>
                            <LogOut />
                            Cerrar sesión
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </SidebarMenuItem>
        </SidebarMenu>
    );
}
