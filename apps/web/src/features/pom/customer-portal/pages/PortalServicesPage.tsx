import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { AlertCircle, Ban, CalendarPlus, Info, Package, Repeat, Send } from 'lucide-react';
import { CLIENT_OVERDUE_CARTERA_BLOCK_MESSAGE, portalDeliveriesEnabled } from '@repo/shared';
import { apiClient, type ApiError } from '../../../../lib/api-client';
import type { ClientPortalOrganization } from '../../../../lib/portal';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { useDeliveryCarteraStatus, useDeliveryProposals, useDeliveryReferences, useRecurringDeliveries } from '../components/deliveries/client-deliveries-api';
import { ClientDeliveryForm } from '../components/deliveries/ClientDeliveryForm';
import { ClientRecurringDeliveryForm } from '../components/deliveries/ClientRecurringDeliveryForm';
import { ClientRecurringDeliveriesTable } from '../components/deliveries/ClientRecurringDeliveriesTable';
import { ClientDeliveryProposalsTable } from '../components/deliveries/ClientDeliveryProposalsTable';
import { isServiceOverdue, usePortalServices } from '../lib/portal-services';
import { PortalServicesTable } from '../components/PortalServicesTable';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../../../components/ui/tabs';
import { useOrganizationName } from '../../../../lib/organization-name';
import { usePortalTerms } from '../lib/portal-terms';

type ServicesTab = 'servicios' | 'recurrentes' | 'programaciones';

function TabCount({ value }: { value: number | undefined }) {
    if (value === undefined) return null;
    return (
        <span className="rounded-full bg-background/80 px-1.5 text-[11px] font-medium text-muted-foreground tabular-nums">
            {value}
        </span>
    );
}

export function PortalServicesPage() {
    const terms = usePortalTerms();
    const organizationName = useOrganizationName();
    const isOnline = useOnlineStatus();
    const [tab, setTab] = useState<ServicesTab>('servicios');
    const [dialog, setDialog] = useState<'single' | 'recurring' | null>(null);
    const [selectedOrganizationId, setSelectedOrganizationId] = useState<string | null>(null);
    const organizationsQuery = useQuery({
        queryKey: ['client-portal-organizations'],
        queryFn: () => apiClient.get<ClientPortalOrganization[]>('/api/customer-portal/organizations'),
    });
    const organizations = organizationsQuery.data;
    const organization =
        organizations?.find((item) => item.organizationId === selectedOrganizationId) ?? organizations?.[0];
    const organizationId = organization?.organizationId ?? '';
    const deliveriesEnabled = !!organization && portalDeliveriesEnabled(organization.enabledModules);
    const activeTab: ServicesTab = deliveriesEnabled ? tab : 'servicios';
    const activeDialog = deliveriesEnabled ? dialog : null;

    const references = useDeliveryReferences(organizationId, deliveriesEnabled);
    const recurring = useRecurringDeliveries(organizationId, deliveriesEnabled);
    const proposals = useDeliveryProposals(organizationId, deliveriesEnabled);
    const carteraStatus = useDeliveryCarteraStatus(organizationId, deliveriesEnabled && activeDialog !== null);
    const carteraBlocked = carteraStatus.data?.blocked === true;
    const active = usePortalServices('activos');
    const done = usePortalServices('realizados');

    const isPending = active.isPending || done.isPending;
    const error = active.error ?? done.error;
    const services = [...(active.data ?? []), ...(done.data ?? [])];
    const overdue = services.filter(isServiceOverdue).length;
    const hasReferences = (references.data?.length ?? 0) > 0;
    const canSchedule = deliveriesEnabled && hasReferences && isOnline;
    const pendingProposals = proposals.data?.filter((proposal) => proposal.status === 'PENDIENTE').length ?? 0;

    return (
        <div className="flex w-full flex-col gap-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex flex-col gap-1">
                    <h1 className="text-2xl font-semibold text-foreground">Mis servicios</h1>
                    <p className="text-sm text-muted-foreground">
                        {isPending
                            ? 'Servicios programados de tus solicitudes y rutas fijas.'
                            : `${active.data?.length ?? 0} activos · ${overdue} atrasados · ${done.data?.length ?? 0} realizados en los últimos 90 días`}
                    </p>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                    {organizations && organizations.length > 1 && organization && (
                        <Select
                            value={organization.organizationId}
                            onValueChange={(value) => {
                                setSelectedOrganizationId(value);
                                const next = organizations.find((item) => item.organizationId === value);
                                if (!next || !portalDeliveriesEnabled(next.enabledModules)) {
                                    setTab('servicios');
                                    setDialog(null);
                                }
                            }}
                        >
                            <SelectTrigger className="w-full sm:w-56" aria-label="Organización">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {organizations.map((item) => (
                                    <SelectItem key={item.organizationId} value={item.organizationId}>
                                        {item.organizationName}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}
                    {deliveriesEnabled && (
                        <>
                            <Button variant="outline" disabled={!canSchedule} onClick={() => setDialog('recurring')}>
                                <Repeat />
                                Entregas recurrentes
                            </Button>
                            <Button disabled={!canSchedule} onClick={() => setDialog('single')}>
                                <CalendarPlus />
                                Solicitar entrega
                            </Button>
                        </>
                    )}
                </div>
            </div>

            {deliveriesEnabled && !references.isPending && !hasReferences && (
                <p className="flex items-start gap-2 rounded-lg border border-dashed border-border px-3 py-2.5 text-sm text-muted-foreground">
                    <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    Podrás solicitar entregas en planta con tu propia flota cuando tengas una solicitud sin recogida
                    aceptada y con contrato vigente.
                </p>
            )}

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>{(error as ApiError).message ?? 'No se pudieron cargar tus servicios.'}</AlertDescription>
                </Alert>
            )}

            <Tabs value={activeTab} onValueChange={(value) => setTab(value as ServicesTab)} className="gap-4">
                <TabsList variant={'line'} className="w-full justify-start sm:w-fit">
                    <TabsTrigger value="servicios" className="flex-none px-3">
                        <Package aria-hidden="true" />
                        Servicios
                        <TabCount value={isPending ? undefined : services.length} />
                    </TabsTrigger>
                    {deliveriesEnabled && (
                        <TabsTrigger value="recurrentes" className="flex-none px-3">
                            <Repeat aria-hidden="true" />
                            Entregas recurrentes
                            <TabCount value={recurring.data?.length} />
                        </TabsTrigger>
                    )}
                    {deliveriesEnabled && (
                        <TabsTrigger value="programaciones" className="flex-none px-3">
                            <Send aria-hidden="true" />
                            Solicitudes de entrega
                            {pendingProposals > 0 ? (
                                <span className="rounded-full bg-primary px-1.5 text-[11px] font-medium text-primary-foreground tabular-nums">
                                    {pendingProposals} en revisión
                                </span>
                            ) : (
                                <TabCount value={proposals.data?.length} />
                            )}
                        </TabsTrigger>
                    )}
                </TabsList>

                <TabsContent value="servicios" className="flex flex-col gap-3">
                    <p className="text-sm text-muted-foreground">
                        {terms.wasteEnabled ? 'Recolecciones' : 'Recogidas'} y entregas ya programadas. Usa el menú de cada fila para ver el detalle o
                        solicitar un cambio.
                    </p>
                    {isPending ? (
                        <TableSkeleton />
                    ) : (
                        <PortalServicesTable
                            services={services}
                            organizationId={organization?.organizationId}
                            proposals={deliveriesEnabled ? proposals.data : undefined}
                        />
                    )}
                </TabsContent>

                {deliveriesEnabled && organization && (
                    <TabsContent value="recurrentes" className="flex flex-col gap-3">
                        <p className="text-sm text-muted-foreground">
                            Entregas que se repiten cada semana con tu flota. Desde el menú de cada fila puedes
                            solicitar un cambio, pausarlas o terminarlas.
                        </p>
                        {recurring.isPending ? (
                            <TableSkeleton />
                        ) : (
                            <ClientRecurringDeliveriesTable
                                organizationId={organization.organizationId}
                                recurring={recurring.data ?? []}
                                proposals={proposals.data}
                            />
                        )}
                    </TabsContent>
                )}

                {deliveriesEnabled && organization && (
                    <TabsContent value="programaciones" className="flex flex-col gap-3">
                        <p className="text-sm text-muted-foreground">
                            Solicitudes de entrega que enviaste. {organizationName} las revisa y las aprueba, ajusta o rechaza;
                            mientras estén en revisión puedes cancelarlas.
                        </p>
                        {proposals.isPending ? (
                            <TableSkeleton />
                        ) : (
                            <ClientDeliveryProposalsTable
                                organizationId={organization.organizationId}
                                proposals={proposals.data ?? []}
                            />
                        )}
                    </TabsContent>
                )}
            </Tabs>

            <ResponsiveDialog open={activeDialog !== null} onOpenChange={(open) => !open && setDialog(null)}>
                <ResponsiveDialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                    {activeDialog !== null && carteraStatus.isPending && (
                        <div className="flex flex-col gap-3">
                            <Skeleton className="h-6 w-1/2" />
                            <Skeleton className="h-24 w-full rounded-lg" />
                        </div>
                    )}
                    {activeDialog !== null && carteraBlocked && (
                        <>
                            <DialogHeader>
                                <DialogTitle>
                                    {activeDialog === 'recurring' ? 'Entregas recurrentes' : 'Solicitar entrega'}
                                </DialogTitle>
                                <DialogDescription className="sr-only">
                                    Acción bloqueada por cartera vencida
                                </DialogDescription>
                            </DialogHeader>
                            <Alert variant="destructive">
                                <Ban />
                                <AlertDescription>
                                    {carteraStatus.data?.message ?? CLIENT_OVERDUE_CARTERA_BLOCK_MESSAGE}
                                </AlertDescription>
                            </Alert>
                            <DialogFooter>
                                <Button variant="outline" onClick={() => setDialog(null)}>
                                    Cerrar
                                </Button>
                            </DialogFooter>
                        </>
                    )}
                    {activeDialog !== null && !carteraStatus.isPending && !carteraBlocked && activeDialog === 'single' && organization && references.data && (
                        <ClientDeliveryForm
                            organizationId={organization.organizationId}
                            references={references.data}
                            onDone={() => setDialog(null)}
                        />
                    )}
                    {activeDialog !== null && !carteraStatus.isPending && !carteraBlocked && activeDialog === 'recurring' && organization && references.data && (
                        <ClientRecurringDeliveryForm
                            organizationId={organization.organizationId}
                            references={references.data}
                            onDone={() => setDialog(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>
        </div>
    );
}

function TableSkeleton() {
    return (
        <OfflineOrSkeleton>
            <div className="flex flex-col gap-3">
                <Skeleton className="h-10 w-full rounded-lg" />
                <Skeleton className="h-16 w-full rounded-lg" />
                <Skeleton className="h-16 w-full rounded-lg" />
                <Skeleton className="h-16 w-full rounded-lg" />
            </div>
        </OfflineOrSkeleton>
    );
}
