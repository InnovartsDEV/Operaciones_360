import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Client, ScheduledService, Vehicle } from '@repo/shared';
import { addDays, format, startOfWeek } from 'date-fns';
import { es } from 'date-fns/locale';
import { Ban, AlertCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requireActiveOrganization } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { AppLayout } from '../components/AppLayout';
import { Button } from '../components/ui/button';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Popover, PopoverContent, PopoverTrigger } from '../components/ui/popover';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '../components/ui/dialog';

export const Route = createFileRoute('/route-schedule')({
    beforeLoad: async ({ context }) => {
        await requireActiveOrganization(context.queryClient);
    },
    component: RouteSchedulePage,
});

type WeekDay = { date: string; services: ScheduledService[] };

function isoDate(date: Date) {
    return format(date, 'yyyy-MM-dd');
}

function weekQueryKey(start: string) {
    return ['route-schedule-week', start] as const;
}

function weekRangeLabel(weekStart: Date, weekEnd: Date) {
    const sameMonth = weekStart.getMonth() === weekEnd.getMonth();
    const sameYear = weekStart.getFullYear() === weekEnd.getFullYear();
    if (sameMonth) return format(weekStart, 'MMMM yyyy', { locale: es });
    if (sameYear) {
        return `${format(weekStart, 'MMMM', { locale: es })} – ${format(weekEnd, 'MMMM yyyy', { locale: es })}`;
    }
    return `${format(weekStart, 'MMMM yyyy', { locale: es })} – ${format(weekEnd, 'MMMM yyyy', { locale: es })}`;
}

function ClientName({ clientId }: { clientId: string }) {
    const { data } = useQuery({
        queryKey: ['client', clientId] as const,
        queryFn: () => apiClient.get<Client>(`/api/clients/${clientId}`),
    });
    return <>{data?.name ?? clientId}</>;
}

function ServiceChip({
    service,
    vehicle,
    onExclude,
    canExclude,
}: {
    service: ScheduledService;
    vehicle: Vehicle | undefined;
    onExclude: (service: ScheduledService) => void;
    canExclude: boolean;
}) {
    return (
        <Popover>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    className="flex w-full items-center gap-1.5 rounded-md border border-primary/20 bg-primary/10 px-1.5 py-1 text-left text-xs text-primary transition-colors hover:bg-primary/20"
                >
                    <span className="truncate font-medium">
                        <ClientName clientId={service.clientId} />
                    </span>
                </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-64">
                <div className="flex flex-col gap-1">
                    <p className="font-medium text-foreground">
                        <ClientName clientId={service.clientId} />
                    </p>
                    <p className="font-mono text-xs text-muted-foreground">{vehicle?.plate ?? service.vehicleId}</p>
                </div>
                {canExclude && (
                    <Button
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => onExclude(service)}
                    >
                        <Ban />
                        Excluir para esta fecha
                    </Button>
                )}
            </PopoverContent>
        </Popover>
    );
}

function RouteSchedulePage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
    const [excludeTarget, setExcludeTarget] = useState<ScheduledService | null>(null);
    const [reason, setReason] = useState('');

    const weekStartIso = isoDate(weekStart);

    const { data: vehicles } = useQuery({
        queryKey: ['vehicles'] as const,
        queryFn: () => apiClient.get<Vehicle[]>('/api/vehicles'),
    });
    const vehicleById = new Map((vehicles ?? []).map((vehicle) => [vehicle.id, vehicle]));

    const {
        data: week,
        isPending,
        error,
    } = useQuery({
        queryKey: weekQueryKey(weekStartIso),
        queryFn: () => apiClient.get<WeekDay[]>(`/api/route-schedule/week?start=${weekStartIso}`),
    });

    const exclude = useMutation({
        mutationFn: (service: ScheduledService) =>
            apiClient.post('/api/route-schedule/exclude', {
                fixedRouteStopId: service.fixedRouteStopId,
                date: service.serviceDate,
                reason: reason || undefined,
            }),
        onSuccess: async () => {
            toast.success('Servicio excluido para esta fecha.');
            setExcludeTarget(null);
            setReason('');
            await queryClient.invalidateQueries({ queryKey: weekQueryKey(weekStartIso) });
        },
        onError: (err) => {
            toast.error((err as ApiError).message ?? 'No se pudo excluir el servicio.');
        },
    });

    const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
    const weekEnd = addDays(weekStart, 6);
    const canExclude = can('fixedRoute', 'exclude');

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Programación' }]}>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold text-foreground">Programación semanal</h1>
                    <p className="text-sm capitalize text-muted-foreground">{weekRangeLabel(weekStart, weekEnd)}</p>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="icon-sm" onClick={() => setWeekStart(addDays(weekStart, -7))}>
                        <ChevronLeft />
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }))}
                    >
                        Hoy
                    </Button>
                    <Button variant="outline" size="icon-sm" onClick={() => setWeekStart(addDays(weekStart, 7))}>
                        <ChevronRight />
                    </Button>
                </div>
            </div>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudo cargar la programación.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <div className="grid grid-cols-7 gap-2">
                    {Array.from({ length: 7 }).map((_, i) => (
                        <Skeleton key={i} className="h-96 w-full" />
                    ))}
                </div>
            )}

            {!isPending && week && (
                <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-border bg-border">
                    {days.map((date) => {
                        const iso = isoDate(date);
                        const day = week.find((d) => d.date === iso);
                        const services = day?.services ?? [];
                        const isToday = isoDate(new Date()) === iso;
                        return (
                            <div key={iso} className="flex flex-col bg-background">
                                <div
                                    className={`flex flex-col items-center gap-0.5 border-b border-border p-2 text-center ${
                                        isToday ? 'bg-primary/10' : ''
                                    }`}
                                >
                                    <span className="text-[11px] capitalize text-muted-foreground">
                                        {format(date, 'EEE', { locale: es })}
                                    </span>
                                    <span
                                        className={`flex size-6 items-center justify-center rounded-full text-sm font-medium ${
                                            isToday ? 'bg-primary text-primary-foreground' : 'text-foreground'
                                        }`}
                                    >
                                        {format(date, 'd')}
                                    </span>
                                </div>
                                <div className="flex min-h-24 flex-1 flex-col gap-1 overflow-y-auto p-1.5 sm:max-h-[28rem]">
                                    {services.map((service) => (
                                        <ServiceChip
                                            key={service.id}
                                            service={service}
                                            vehicle={vehicleById.get(service.vehicleId)}
                                            onExclude={setExcludeTarget}
                                            canExclude={canExclude}
                                        />
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            <Dialog
                open={!!excludeTarget}
                onOpenChange={(open) => {
                    if (!open) {
                        setExcludeTarget(null);
                        setReason('');
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Excluir servicio</DialogTitle>
                        <DialogDescription>
                            Excluye este servicio solo para {excludeTarget?.serviceDate.slice(0, 10)}. La ruta fija no
                            se modifica.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-2">
                        <Label htmlFor="exclude-reason">Motivo (opcional)</Label>
                        <Textarea id="exclude-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
                    </div>
                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setExcludeTarget(null)}>
                            Cancelar
                        </Button>
                        <Button
                            variant="destructive"
                            disabled={exclude.isPending}
                            onClick={() => excludeTarget && exclude.mutate(excludeTarget)}
                        >
                            {exclude.isPending ? 'Excluyendo…' : 'Excluir'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}
