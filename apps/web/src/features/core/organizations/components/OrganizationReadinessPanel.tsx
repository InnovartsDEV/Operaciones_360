import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    ORGANIZATION_READINESS_GROUPS,
    ORGANIZATION_READINESS_GROUP_LABELS,
    type StandardCatalogsResult,
} from '@repo/shared';
import { AlertCircle, CheckCircle2, Circle, CircleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, type ApiError } from '../../../../lib/api-client';
import { organizationReadinessQueryOptions } from '../lib/organization-config';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { Skeleton } from '../../../../components/ui/skeleton';

export function OrganizationReadinessPanel({
    organizationId,
    scope,
    canLoadCatalogs = false,
}: {
    organizationId: string;
    scope: 'admin' | 'active';
    canLoadCatalogs?: boolean;
}) {
    const queryClient = useQueryClient();
    const readiness = useQuery(organizationReadinessQueryOptions(organizationId, scope));
    const loadCatalogs = useMutation({
        mutationFn: () =>
            apiClient.post<StandardCatalogsResult>(`/api/admin/organizations/${organizationId}/standard-catalogs`),
        onSuccess: (result) => {
            const total = result.created.reduce((sum, catalog) => sum + catalog.codes.length, 0);
            toast.success(total > 0 ? `Se cargaron ${total} valores de catálogo.` : 'Los catálogos básicos ya estaban cargados.');
        },
        onSettled: () => queryClient.invalidateQueries({ queryKey: ['organization-readiness'] }),
    });

    const data = readiness.data;
    const pending = data?.items.filter((item) => item.required && !item.ready).length ?? 0;

    return (
        <section className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-medium">Qué falta para operar</h3>
                {data && (
                    <Badge variant={data.ready ? 'default' : 'outline'}>
                        {data.ready ? 'Lista para operar' : `${pending} pendiente${pending === 1 ? '' : 's'}`}
                    </Badge>
                )}
            </div>
            {readiness.error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(readiness.error as ApiError).message ?? 'No se pudo revisar la organización.'}
                    </AlertDescription>
                </Alert>
            )}
            {readiness.isPending && <Skeleton className="h-40 w-full" />}
            {data && canLoadCatalogs && data.missingStandardCatalogs && (
                <Alert>
                    <CircleAlert />
                    <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                        <span>Faltan catálogos básicos. Se cargan sin cambiar los valores que ya existen.</span>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={loadCatalogs.isPending}
                            onClick={() => loadCatalogs.mutate()}
                        >
                            {loadCatalogs.isPending ? 'Cargando…' : 'Cargar catálogos básicos'}
                        </Button>
                    </AlertDescription>
                </Alert>
            )}
            {loadCatalogs.error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(loadCatalogs.error as ApiError).message ?? 'No se pudieron cargar los catálogos.'}
                    </AlertDescription>
                </Alert>
            )}
            {data &&
                ORGANIZATION_READINESS_GROUPS.map((group) => {
                    const items = data.items.filter((item) => item.group === group);
                    if (items.length === 0) return null;
                    return (
                        <div key={group} className="grid gap-1">
                            <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                                {ORGANIZATION_READINESS_GROUP_LABELS[group]}
                            </h4>
                            <ul className="divide-y divide-border">
                                {items.map((item) => {
                                    const Icon = item.ready ? CheckCircle2 : item.required ? CircleAlert : Circle;
                                    return (
                                        <li key={item.key} className="flex items-start gap-3 py-2">
                                            <Icon
                                                aria-hidden
                                                className={
                                                    item.ready
                                                        ? 'mt-0.5 size-4 shrink-0 text-primary'
                                                        : item.required
                                                          ? 'mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400'
                                                          : 'mt-0.5 size-4 shrink-0 text-muted-foreground'
                                                }
                                            />
                                            <div className="grid min-w-0 flex-1 gap-0.5">
                                                <span className="text-sm font-medium">
                                                    {item.label}
                                                    {item.count !== undefined && (
                                                        <span className="font-normal text-muted-foreground"> · {item.count}</span>
                                                    )}
                                                </span>
                                                <span className="text-sm text-muted-foreground">{item.description}</span>
                                            </div>
                                            <span className="sr-only">
                                                {item.ready ? 'Listo' : item.required ? 'Falta' : 'Opcional'}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    );
                })}
        </section>
    );
}
