import { useMemo, useState } from 'react';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Organization } from '@repo/shared';
import { Building2, ChevronsUpDown, LifeBuoy, Loader2, Plus, Settings2 } from 'lucide-react';
import { toast } from 'sonner';
import { authClient } from '../lib/auth-client';
import { apiClient } from '../lib/api-client';
import { switchOrganization } from '../lib/organization';
import { usePermissions } from '../lib/permissions';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from './ui/sidebar';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { OrganizationForm } from './forms/OrganizationForm';

export function OrgSwitcher() {
    const { isMobile } = useSidebar();
    const navigate = useNavigate();
    const router = useRouter();
    const queryClient = useQueryClient();
    const { isSuperAdmin } = usePermissions();
    const { data: activeOrganization } = authClient.useActiveOrganization();
    const { data: organizations } = authClient.useListOrganizations();
    const { data: supportOrganizations } = useQuery({
        queryKey: ['admin-organizations'],
        queryFn: () => apiClient.get<Organization[]>('/api/admin/organizations'),
        enabled: isSuperAdmin,
    });
    const [showCreate, setShowCreate] = useState(false);

    const supportOnlyOrganizations = useMemo(() => {
        const memberOrgIds = new Set((organizations ?? []).map((org) => org.id));
        return (supportOrganizations ?? []).filter((org) => !memberOrgIds.has(org.id));
    }, [organizations, supportOrganizations]);

    const switchMutation = useMutation({
        mutationFn: (variables: { organizationId: string; support?: boolean }) =>
            switchOrganization(queryClient, router, variables),
        onError: (error) => {
            toast.error((error as { message?: string }).message ?? 'No se pudo cambiar de organización.');
        },
    });

    return (
        <>
            <SidebarMenu>
                <SidebarMenuItem>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <SidebarMenuButton size="lg">
                                <div className="flex aspect-square size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg">
                                    {activeOrganization?.logo ? (
                                        <img
                                            src={activeOrganization.logo}
                                            alt=""
                                            className="size-full object-contain"
                                        />
                                    ) : (
                                        <img
                                            src="/logo-icon-128.webp"
                                width={128}
                                height={128}
                                loading="lazy"
                                            alt=""
                                            className="size-full object-contain"
                                        />
                                    )}
                                </div>
                                <div className="flex min-w-0 flex-col group-data-[collapsible=icon]:hidden">
                                    <span className="truncate text-sm font-semibold text-foreground">
                                        {activeOrganization?.name ?? 'Elegir organización'}
                                    </span>
                                    <span className="truncate text-xs text-muted-foreground">
                                        {switchMutation.isPending ? 'Cambiando…' : 'Panel operativo'}
                                    </span>
                                </div>
                                {switchMutation.isPending ? (
                                    <Loader2 className="ml-auto size-4 animate-spin group-data-[collapsible=icon]:hidden" />
                                ) : (
                                    <ChevronsUpDown className="ml-auto group-data-[collapsible=icon]:hidden" />
                                )}
                            </SidebarMenuButton>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                            className="w-(--radix-dropdown-menu-trigger-width) min-w-56"
                            align="start"
                            side={isMobile ? 'bottom' : 'right'}
                        >
                            <DropdownMenuLabel className="text-xs text-muted-foreground">
                                Organizaciones
                            </DropdownMenuLabel>
                            <DropdownMenuGroup>
                                {organizations?.map((org) => (
                                    <DropdownMenuItem
                                        key={org.id}
                                        disabled={switchMutation.isPending}
                                        onSelect={() => switchMutation.mutate({ organizationId: org.id })}
                                    >
                                        <Building2 />
                                        <span className="truncate">{org.name}</span>
                                        {org.id === activeOrganization?.id && (
                                            <span className="ml-auto text-xs text-muted-foreground">Activa</span>
                                        )}
                                    </DropdownMenuItem>
                                ))}
                                {!organizations?.length && (
                                    <DropdownMenuItem disabled>Sin organizaciones</DropdownMenuItem>
                                )}
                            </DropdownMenuGroup>

                            {isSuperAdmin && (
                                <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuLabel className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                        <LifeBuoy className="size-3.5" aria-hidden="true" />
                                        Modo soporte
                                    </DropdownMenuLabel>
                                    <DropdownMenuGroup className="max-h-64 overflow-y-auto">
                                        {supportOnlyOrganizations.map((org) => (
                                            <DropdownMenuItem
                                                key={org.id}
                                                disabled={switchMutation.isPending}
                                                onSelect={() =>
                                                    switchMutation.mutate({ organizationId: org.id, support: true })
                                                }
                                            >
                                                <Building2 />
                                                <span className="truncate">{org.name}</span>
                                            </DropdownMenuItem>
                                        ))}
                                        {!supportOnlyOrganizations.length && (
                                            <DropdownMenuItem disabled>No hay otras organizaciones</DropdownMenuItem>
                                        )}
                                    </DropdownMenuGroup>
                                </>
                            )}

                            {isSuperAdmin && (
                                <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onSelect={() => setShowCreate(true)}>
                                        <Plus />
                                        Crear organización
                                    </DropdownMenuItem>
                                </>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={() => navigate({ to: '/organizations' })}>
                                <Settings2 />
                                Gestionar organizaciones
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </SidebarMenuItem>
            </SidebarMenu>

            <ResponsiveDialog open={showCreate} onOpenChange={setShowCreate}>
                <ResponsiveDialogContent>
                    <OrganizationForm onDone={() => setShowCreate(false)} />
                </ResponsiveDialogContent>
            </ResponsiveDialog>
        </>
    );
}
