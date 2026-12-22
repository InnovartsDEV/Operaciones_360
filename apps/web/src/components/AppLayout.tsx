import { useCallback, useMemo, type ReactNode } from 'react';
import { Link, useRouterState } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { DeliveryProposalPendingCount } from '@repo/shared';
import { motion } from 'motion/react';
import { pageFade } from '../lib/motion';
import { NAV_GROUPS, PINNED_NAV_LINKS, type NavLink } from '../lib/nav-links';
import { usePermissions } from '../lib/permissions';
import { isOrgAdmin as hasOrgAdminRole } from '../lib/roles';
import { apiClient } from '../lib/api-client';
import { STALE } from '../lib/query-config';
import { deliveryProposalsPendingCountQueryKey } from '../lib/delivery-proposal-review';
import { useApplyBranding } from '../lib/org-branding';
import { OrgSwitcher } from './OrgSwitcher';
import { NavUser } from './NavUser';
import { SidebarNav, SidebarSearch } from './SidebarNav';
import { NotificationsWatcher } from './notifications/NotificationsWatcher';
import { DeliveryProposalsStream } from './notifications/DeliveryProposalsStream';
import { OfflineBanner } from './pwa/OfflineBanner';
import { InstallBanner } from './pwa/InstallBanner';
import {
    SidebarProvider,
    Sidebar,
    SidebarHeader,
    SidebarContent,
    SidebarFooter,
    SidebarRail,
    SidebarInset,
    SidebarTrigger,
} from './ui/sidebar';
import { Separator } from './ui/separator';
import { HelpButton } from './HelpButton';
import {
    Breadcrumb,
    BreadcrumbList,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from './ui/breadcrumb';

export type BreadcrumbSegment = { label: string; to?: string };

const PENDING_FALLBACK_POLL_MS = 300_000;

export function AppLayout({
    children,
    breadcrumbs,
    fullBleed = false,
}: {
    children: ReactNode;
    breadcrumbs: BreadcrumbSegment[];
    fullBleed?: boolean;
}) {
    const pathname = useRouterState({ select: (s) => s.location.pathname });
    const { can, canAny, hasModule, isSuperAdmin, role } = usePermissions();
    useApplyBranding();

    const canSeeProposals = canAny('deliveryProposal');
    const { data: pendingProposals } = useQuery({
        queryKey: deliveryProposalsPendingCountQueryKey,
        queryFn: () => apiClient.get<DeliveryProposalPendingCount>('/api/delivery-proposals/pending-count'),
        enabled: canSeeProposals,
        staleTime: STALE.transactional,
        refetchOnWindowFocus: true,
        refetchInterval: PENDING_FALLBACK_POLL_MS,
        refetchIntervalInBackground: false,
    });
    const pendingProposalsCount = canSeeProposals ? (pendingProposals?.count ?? 0) : 0;

    const isOrgAdmin = isSuperAdmin || hasOrgAdminRole(role);

    const canSeeLink = useCallback(
        (link: NavLink) => {
            if (link.superadminOnly) return isSuperAdmin;
            if (link.superadminOrResource && isSuperAdmin) return true;
            if (link.adminOnly) return isOrgAdmin;
            if (link.resource) {
                const resources = Array.isArray(link.resource) ? link.resource : [link.resource];
                if (link.action) return resources.some((resource) => can(resource, link.action!));
                return resources.some((resource) => canAny(resource));
            }
            return true;
        },
        [can, canAny, isSuperAdmin, isOrgAdmin],
    );

    const wasteEnabled = hasModule('WASTE');
    const visibleGroups = useMemo(
        () =>
            NAV_GROUPS.map((group) => ({
                ...group,
                items: group.items
                    .filter(canSeeLink)
                    .map((link) => (wasteEnabled ? link : { ...link, ...link.withoutWaste })),
            })),
        [canSeeLink, wasteEnabled],
    );

    const pinnedLinks = useMemo(
        () =>
            PINNED_NAV_LINKS.filter(canSeeLink).map((link) => ({
                ...link,
                badge: pendingProposalsCount,
            })),
        [canSeeLink, pendingProposalsCount],
    );

    return (
        <SidebarProvider defaultOpen={!fullBleed}>
            <Sidebar collapsible="icon">
                <SidebarHeader>
                    <OrgSwitcher />
                    <SidebarSearch groups={visibleGroups} pinned={pinnedLinks} />
                </SidebarHeader>

                <SidebarContent>
                    <SidebarNav groups={visibleGroups} pinned={pinnedLinks} pathname={pathname} />
                </SidebarContent>

                <SidebarFooter>
                    <NavUser />
                </SidebarFooter>
                <SidebarRail />
            </Sidebar>

            <NotificationsWatcher latest={canSeeProposals ? pendingProposals : undefined} />
            <DeliveryProposalsStream enabled={canSeeProposals} />

            <SidebarInset>
                <header className="sticky top-0 z-10 flex min-h-14 shrink-0 items-center gap-2 border-b border-topbar-border bg-topbar px-4 pt-[env(safe-area-inset-top)]">
                    <SidebarTrigger className="-ml-1" />
                    <Separator orientation="vertical" className="mr-2" />
                    <Breadcrumb className="min-w-0">
                        <BreadcrumbList className="flex-nowrap">
                            {breadcrumbs.map((segment, index) => {
                                const isLast = index === breadcrumbs.length - 1;
                                return (
                                    <span
                                        key={segment.label}
                                        className={
                                            isLast
                                                ? 'flex min-w-0 items-center gap-1.5'
                                                : 'hidden items-center gap-1.5 sm:flex'
                                        }
                                    >
                                        <BreadcrumbItem className={isLast ? 'min-w-0' : undefined}>
                                            {isLast || !segment.to ? (
                                                <BreadcrumbPage className="truncate">{segment.label}</BreadcrumbPage>
                                            ) : (
                                                <BreadcrumbLink asChild>
                                                    <Link to={segment.to}>{segment.label}</Link>
                                                </BreadcrumbLink>
                                            )}
                                        </BreadcrumbItem>
                                        {!isLast && <BreadcrumbSeparator />}
                                    </span>
                                );
                            })}
                        </BreadcrumbList>
                    </Breadcrumb>
                    <div className="ml-auto">
                        <HelpButton visible={wasteEnabled} />
                    </div>
                </header>
                <div className="flex flex-col gap-3 px-4 pt-4 empty:hidden md:px-6">
                    <OfflineBanner />
                    <InstallBanner />
                </div>
                <motion.main
                    key={pathname}
                    {...pageFade}
                    className={fullBleed ? 'flex min-w-0 flex-1 flex-col' : 'flex min-w-0 flex-1 flex-col gap-4 p-4 md:p-6'}
                >
                    {children}
                </motion.main>
            </SidebarInset>
        </SidebarProvider>
    );
}
