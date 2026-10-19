import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertCircle, History } from 'lucide-react';
import { driverHistoryQueryOptions } from '../../lib/driver-portal';
import { ApiError } from '../../lib/api-client';
import { DriverSubpageHeader } from '../../components/driver-portal/DriverSubpageHeader';
import { DriverServiceCard } from '../../components/driver-portal/DriverServiceCard';
import { Alert, AlertDescription } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Skeleton } from '../../components/ui/skeleton';
import { OfflineOrSkeleton } from '../../components/pwa/OfflineOrSkeleton';
import { PageSizeSelect } from '../../components/page-size-select';
import { DEFAULT_PAGE_SIZE } from '../../lib/page-size';

export const Route = createFileRoute('/conductor/historial')({
    component: DriverHistoryPage,
});

function DriverHistoryPage() {
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
    const { data, isPending, isFetching, error } = useQuery({
        ...driverHistoryQueryOptions(page, pageSize),
        placeholderData: keepPreviousData,
    });

    const totalPages = data ? Math.max(Math.ceil(data.total / data.pageSize), 1) : 1;

    return (
        <>
            <DriverSubpageHeader
                title="Historial de servicios"
                description={data ? `${data.total} servicios registrados` : 'Servicios que has atendido.'}
            />

            {error && !data && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudo cargar tu historial.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-3">
                        <Skeleton className="h-20 w-full rounded-xl" />
                        <Skeleton className="h-20 w-full rounded-xl" />
                        <Skeleton className="h-20 w-full rounded-xl" />
                    </div>
                </OfflineOrSkeleton>
            )}

            {data && data.items.length === 0 && (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-12 text-center">
                    <History className="size-8 text-muted-foreground" aria-hidden="true" />
                    <p className="text-sm text-muted-foreground">Aún no tienes servicios en tu historial.</p>
                </div>
            )}

            {data && data.items.length > 0 && (
                <div className="grid gap-3 md:grid-cols-2" aria-busy={isFetching}>
                    {data.items.map((service) => (
                        <DriverServiceCard key={service.id} service={service} showDate />
                    ))}
                </div>
            )}

            {data && totalPages > 1 && (
                <div className="flex items-center justify-between gap-3">
                    <Button
                        variant="outline"
                        onClick={() => setPage((p) => Math.max(p - 1, 1))}
                        disabled={page <= 1 || isFetching}
                    >
                        Anterior
                    </Button>
                    <span className="text-sm text-muted-foreground tabular-nums">
                        Página {page} de {totalPages}
                    </span>
                    <Button
                        variant="outline"
                        onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                        disabled={page >= totalPages || isFetching}
                    >
                        Siguiente
                    </Button>
                </div>
            )}

            {data && (
                <div className="flex items-center justify-end gap-2">
                    <span className="text-sm text-muted-foreground">Por página</span>
                    <PageSizeSelect
                        id="driver-history-page-size"
                        value={pageSize}
                        onChange={(value) => {
                            setPageSize(value);
                            setPage(1);
                        }}
                    />
                </div>
            )}
        </>
    );
}
