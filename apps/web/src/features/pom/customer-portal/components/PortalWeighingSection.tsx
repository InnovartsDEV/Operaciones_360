import { Link } from '@tanstack/react-router';
import type { ClientPortalWeighingLink } from '@repo/shared';
import { ArrowRight, Download, Scale } from 'lucide-react';
import { portalWeighingTicketUrl } from '../lib/portal-services';
import { Button } from '../../../../components/ui/button';
import { usePortalTicketNumberFormatter } from '../../../../lib/ticket-number';
import { Section } from './PortalDetailParts';
import { usePortalTerms } from '../lib/portal-terms';

type PortalWeighingSectionProps = {
    weighing: ClientPortalWeighingLink | null | undefined;
    sectionVariant?: 'card' | 'inline';
    title?: string;
};

export function PortalWeighingSection({
    weighing,
    sectionVariant,
    title = 'Pesaje en báscula',
}: PortalWeighingSectionProps) {
    const terms = usePortalTerms();
    const formatTicket = usePortalTicketNumberFormatter(weighing?.organizationId);
    if (!weighing) return null;
    const finalized = weighing.status === 'FINALIZADO';
    const ticketLabel = weighing.ticketNumber !== null ? `Tiquete No. ${formatTicket(weighing.ticketNumber)}` : 'Tiquete de pesaje';
    return (
        <Section
            title={title}
            hint={`Tiquete y resumen del pesaje de tus ${terms.items} en planta.`}
            variant={sectionVariant}
        >
            <div className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <Scale className="size-[18px]" aria-hidden="true" />
                    </span>
                    <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="text-sm font-medium text-foreground">{ticketLabel}</span>
                        <span className="text-xs text-muted-foreground">
                            {finalized ? 'Pesaje finalizado' : 'En planta · pesaje en curso'}
                        </span>
                    </div>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" className="min-h-9 flex-1 sm:flex-none" asChild>
                        <a
                            href={portalWeighingTicketUrl(weighing.tripId, finalized ? 'exit' : 'entry')}
                            target="_blank"
                            rel="noreferrer"
                        >
                            <Download />
                            Descargar tiquete
                        </a>
                    </Button>
                    <Button size="sm" className="min-h-9 flex-1 sm:flex-none" asChild>
                        <Link to="/portal/pesajes/$tripId" params={{ tripId: weighing.tripId }}>
                            Ver pesaje
                            <ArrowRight />
                        </Link>
                    </Button>
                </div>
            </div>
        </Section>
    );
}
