import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { DisposalSite, DisposalSiteTreatmentLink } from '@repo/shared';
import { AlertCircle, ArrowRight } from 'lucide-react';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { usePermissions } from '../../../../lib/permissions';
import { disposalSitesQueryKey } from '../../../tms/disposal-sites/components/DisposalSiteForm';
import { Button } from '../../../../components/ui/button';
import { Badge } from '../../../../components/ui/badge';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import {
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '../../../../components/ui/dialog';

export function DisposalSiteTreatmentsDialog({
    site,
    onClose,
}: {
    site: DisposalSite;
    onClose: () => void;
}) {
    const { can } = usePermissions();

    const {
        data: links,
        isPending,
        error,
    } = useQuery({
        queryKey: [disposalSitesQueryKey[0], site.id, 'treatment-links'],
        queryFn: () =>
            apiClient.get<DisposalSiteTreatmentLink[]>(`/api/disposal-sites/${site.id}/treatment-links`),
    });

    return (
        <ResponsiveDialog open onOpenChange={(open) => !open && onClose()}>
            <ResponsiveDialogContent size="wide">
                <DialogHeader>
                    <DialogTitle>Residuos y tratamientos</DialogTitle>
                    <DialogDescription>
                        Pares de tipo de residuo y tratamiento cuya disposición final se realiza en {site.name}.
                        Se configuran desde Tratamientos.
                    </DialogDescription>
                </DialogHeader>

                <div className="-mr-2 flex max-h-[calc(100svh-15rem)] min-h-0 flex-col gap-3 overflow-y-auto pr-2">
                    {error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(error as ApiError).message ?? 'No se pudieron cargar los tratamientos.'}
                            </AlertDescription>
                        </Alert>
                    )}

                    {isPending && (
                        <div className="flex flex-col gap-1.5">
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-10 w-full" />
                        </div>
                    )}

                    {links && links.length > 0 && (
                        <div className="flex flex-col gap-1.5">
                            {links.map((link) => (
                                <div
                                    key={link.id}
                                    className="grid items-center gap-2 rounded-lg border border-border border-l-4 border-l-primary bg-primary/5 px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"
                                >
                                    <div className="flex min-w-0 flex-col items-start gap-1">
                                        <Badge
                                            variant="secondary"
                                            className="h-auto max-w-full rounded-lg py-0.5 text-sm font-medium whitespace-normal wrap-break-word"
                                        >
                                            {link.wasteType.name}
                                        </Badge>
                                        <Badge variant="outline" className="max-w-full bg-background font-mono text-xs">
                                            <span className="truncate">{link.wasteType.code}</span>
                                        </Badge>
                                    </div>
                                    <ArrowRight
                                        className="size-5 shrink-0 text-primary max-sm:rotate-90"
                                        aria-hidden
                                    />
                                    <div className="flex min-w-0 flex-col items-start gap-1">
                                        <Badge
                                            variant="outline"
                                            className="h-auto max-w-full rounded-lg border-primary/40 bg-primary/10 py-0.5 text-sm font-medium whitespace-normal text-primary wrap-break-word"
                                        >
                                            {link.treatment.name}
                                        </Badge>
                                        <Badge variant="outline" className="max-w-full bg-background font-mono text-xs">
                                            <span className="truncate">{link.treatment.code}</span>
                                        </Badge>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {links && links.length === 0 && (
                        <p className="py-4 text-center text-sm text-muted-foreground">
                            Ningún tratamiento dispone residuos en esta celda.
                        </p>
                    )}
                </div>

                <DialogFooter>
                    {can('treatment', 'read') && (
                        <Button type="button" variant="outline" asChild>
                            <Link to="/treatments" onClick={onClose}>
                                Ir a Tratamientos
                            </Link>
                        </Button>
                    )}
                    <Button type="button" variant="ghost" onClick={onClose}>
                        Cerrar
                    </Button>
                </DialogFooter>
            </ResponsiveDialogContent>
        </ResponsiveDialog>
    );
}
