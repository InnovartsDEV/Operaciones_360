import { useEffect } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { DeliveryProposalPendingCount } from '@repo/shared';
import { authClient } from '@/lib/auth-client';
import { deliveryProposalsQueryKey } from '@/lib/delivery-proposal-review';

const STORAGE_PREFIX = 'notifications:last-seen:';

type SeenProposal = { id: string; proposedAt: string };

function readSeen(key: string): SeenProposal | null {
    try {
        const raw = sessionStorage.getItem(STORAGE_PREFIX + key);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as SeenProposal;
        return parsed?.id && parsed?.proposedAt ? parsed : null;
    } catch {
        return null;
    }
}

function writeSeen(key: string, seen: SeenProposal) {
    try {
        sessionStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(seen));
    } catch {
        // sessionStorage unavailable — the watcher just re-baselines on every mount
    }
}

export function NotificationsWatcher({ latest }: { latest?: DeliveryProposalPendingCount }) {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { data: session } = authClient.useSession();
    const { data: activeOrganization } = authClient.useActiveOrganization();
    const organizationId = activeOrganization?.id;
    const userId = session?.user.id;
    const latestProposal = latest?.latest ?? null;

    useEffect(() => {
        if (!organizationId || !userId || !latestProposal) return;
        const key = `${organizationId}:${userId}`;
        const seen = readSeen(key);
        if (!seen) {
            writeSeen(key, latestProposal);
            return;
        }
        if (latestProposal.proposedAt <= seen.proposedAt) return;
        writeSeen(key, latestProposal);
        toast('Llegó una notificación', {
            toasterId: 'notifications',
            description: `${latestProposal.folio} · ${latestProposal.clientName}`,
            action: {
                label: 'Ver',
                onClick: () => navigate({ to: '/delivery-proposals' }),
            },
        });
        void queryClient.invalidateQueries({ queryKey: deliveryProposalsQueryKey });
    }, [organizationId, userId, latestProposal, navigate, queryClient]);

    return null;
}
