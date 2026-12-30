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
import { Button } from './ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from './ui/command';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from './ui/sidebar';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { OrganizationForm } from './forms/OrganizationForm';

function OrganizationOption({
    org,
    active,
    disabled,
    onSelect,
}: {
    org: Organization;
    active?: boolean;
    disabled: boolean;
    onSelect: () => void;
}) {
    const detail = [org.slug, org.nit ? `NIT ${org.nit}` : null].filter(Boolean).join(' · ');
    return (
        <CommandItem
            value={`${org.name} ${detail} ${org.id}`}
            disabled={disabled}
            data-checked={active ? 'true' : undefined}
            onSelect={onSelect}
            className="items-start gap-2.5 py-2"
        >
            <Building2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-sm font-medium text-foreground">{org.name}</span>
                {detail && (
                    <span className="truncate text-xs text-muted-foreground">{detail}</span>
                )}
            </span>
            {active && (
                <span className="mt-0.5 shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                    Activa
                </span>
            )}
        </CommandItem>
    );
}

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
    const [open, setOpen] = useState(false);

    const supportOnlyOrganizations = useMemo(() => {
        const memberOrgIds = new Set((organizations ?? []).map((org) => org.id));
        return (supportOrganizations ?? []).filter((org) => !memberOrgIds.has(org.id));
    }, [organizations, supportOrganizations]);

    const switchMutation = useMutation({
        mutationFn: (variables: { organizationId: string; support?: boolean }) =>
            switchOrganization(queryClient, router, variables),
        onSuccess: () => setOpen(false),
        onError: (error) => {
            toast.error((error as { message?: string }).message ?? 'No se pudo cambiar de organización.');
        },
    });

    return (
        <>
            <SidebarMenu>
                <SidebarMenuItem>
                    <Popover open={open} onOpenChange={setOpen}>
                        <PopoverTrigger asChild>
                            <SidebarMenuButton size="lg" aria-label="Cambiar organización">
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
                        </PopoverTrigger>
                        <PopoverContent
                            className="w-[min(22rem,calc(100vw-2rem))] p-0"
                            align="start"
                            side={isMobile ? 'bottom' : 'right'}
                            sideOffset={8}
                        >
                            <Command>
                                <CommandInput placeholder="Buscar organización…" aria-label="Buscar organización" />
                                <CommandList className="max-h-80">
                                    <CommandEmpty>Sin organizaciones que coincidan.</CommandEmpty>
                                    <CommandGroup heading="Mis organizaciones">
                                        {organizations?.map((org) => (
                                            <OrganizationOption
                                                key={org.id}
                                                org={org}
                                                active={org.id === activeOrganization?.id}
                                                disabled={switchMutation.isPending}
                                                onSelect={() =>
                                                    switchMutation.mutate({ organizationId: org.id })
                                                }
                                            />
                                        ))}
                                        {organizations && organizations.length === 0 && (
                                            <CommandItem disabled value="__sin-organizaciones__">
                                                Sin organizaciones
                                            </CommandItem>
                                        )}
                                    </CommandGroup>

                                    {isSuperAdmin && (
                                        <>
                                            <CommandGroup
                                                heading={
                                                    <span className="flex items-center gap-1.5">
                                                        <LifeBuoy className="size-3.5" aria-hidden="true" />
                                                        Modo soporte
                                                    </span>
                                                }
                                            >
                                                {supportOnlyOrganizations.map((org) => (
                                                    <OrganizationOption
                                                        key={org.id}
                                                        org={org}
                                                        disabled={switchMutation.isPending}
                                                        onSelect={() =>
                                                            switchMutation.mutate({
                                                                organizationId: org.id,
                                                                support: true,
                                                            })
                                                        }
                                                    />
                                                ))}
                                                {supportOnlyOrganizations.length === 0 && (
                                                    <CommandItem disabled value="__sin-soporte__">
                                                        No hay otras organizaciones
                                                    </CommandItem>
                                                )}
                                            </CommandGroup>
                                        </>
                                    )}
                                </CommandList>
                            </Command>
                            <div className="flex flex-col gap-0.5 border-t border-border p-1">
                                {isSuperAdmin && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="w-full justify-start"
                                        onClick={() => {
                                            setOpen(false);
                                            setShowCreate(true);
                                        }}
                                    >
                                        <Plus />
                                        Crear organización
                                    </Button>
                                )}
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="w-full justify-start"
                                    onClick={() => {
                                        setOpen(false);
                                        void navigate({ to: '/organizations' });
                                    }}
                                >
                                    <Settings2 />
                                    Gestionar organizaciones
                                </Button>
                            </div>
                        </PopoverContent>
                    </Popover>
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
