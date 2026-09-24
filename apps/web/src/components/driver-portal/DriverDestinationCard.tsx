import type { DriverDisposalSite } from '@repo/shared';
import { Clock, Factory, MapPin } from 'lucide-react';

export function DriverDestinationCard({ site, title = 'Entregar en' }: { site: DriverDisposalSite; title?: string }) {
    return (
        <section
            aria-label={title}
            className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center"
        >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-foreground text-background">
                <Factory className="size-5" aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-xs font-medium text-muted-foreground">{title}</span>
                <p className="text-sm font-semibold text-foreground">{site.name}</p>
                {site.address && (
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                        <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                        {site.address}
                    </p>
                )}
                {site.schedule && (
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                        {site.schedule}
                    </p>
                )}
            </div>
        </section>
    );
}
