import { bogotaNow } from '@/lib/date-time';
import { useMemo, useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { addDays, format } from 'date-fns';
import type { ClientWeighingReport } from '@repo/shared';
import { AlertCircle, Search, X } from 'lucide-react';
import { apiClient, type ApiError } from '../../../../lib/api-client';
import type { ClientPortalOrganization } from '../../../../lib/portal';
import { formatWeightKg } from '../../../../lib/weighing';
import { PortalWeighingReportTable } from '../components/PortalWeighingReportTable';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { DateRangePicker, type DateRangeValue } from '../../../../components/ui/date-range-picker';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { Skeleton } from '../../../../components/ui/skeleton';
import { usePortalTerms } from '../lib/portal-terms';

const ALL = '__all__';

function defaultRange(): { from: string; to: string } {
    const today = bogotaNow();
    return { from: format(addDays(today, -29), 'yyyy-MM-dd'), to: format(today, 'yyyy-MM-dd') };
}

type Filters = {
    wasteTypeId: string;
    generatorId: string;
    plate: string;
    ticket: string;
};

const EMPTY_FILTERS: Filters = { wasteTypeId: ALL, generatorId: ALL, plate: ALL, ticket: '' };

function FilterSelect({
    label,
    value,
    onChange,
    options,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    options: { value: string; label: string }[];
}) {
    return (
        <Select value={value} onValueChange={onChange}>
            <SelectTrigger className="w-full" aria-label={label}>
                <SelectValue placeholder="Todos" />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value={ALL}>Todos</SelectItem>
                {options.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                        {option.label}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

function FilterField({
    label,
    htmlFor,
    children,
}: {
    label: string;
    htmlFor?: string;
    children: ReactNode;
}) {
    return (
        <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={htmlFor} className="text-xs font-normal text-muted-foreground">
                {label}
            </Label>
            {children}
        </div>
    );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'positive' | 'negative' }) {
    return (
        <div className="flex flex-col gap-0.5 rounded-lg border border-border bg-card px-4 py-3">
            <span className="text-xs text-muted-foreground">{label}</span>
            <span
                className={
                    tone === 'negative'
                        ? 'text-lg font-semibold text-destructive tabular-nums'
                        : tone === 'positive'
                          ? 'text-lg font-semibold text-primary tabular-nums'
                          : 'text-lg font-semibold text-foreground tabular-nums'
                }
            >
                {value}
            </span>
        </div>
    );
}

export function ReportsPage() {
    const terms = usePortalTerms();
    const [selectedOrganizationId, setSelectedOrganizationId] = useState<string | null>(null);
    const [range, setRange] = useState(defaultRange);
    const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);

    const organizationsQuery = useQuery({
        queryKey: ['client-portal-organizations'],
        queryFn: () => apiClient.get<ClientPortalOrganization[]>('/api/customer-portal/organizations'),
    });
    const organizations = organizationsQuery.data;
    const organization =
        organizations?.find((item) => item.organizationId === selectedOrganizationId) ?? organizations?.[0];
    const organizationId = organization?.organizationId ?? '';

    const reportQuery = useQuery({
        queryKey: ['client-portal-weighing-report', organizationId, range.from, range.to],
        queryFn: () =>
            apiClient.get<ClientWeighingReport>(
                `/api/customer-portal/organizations/${organizationId}/reports/weighings?from=${range.from}&to=${range.to}`,
            ),
        enabled: !!organizationId,
        placeholderData: keepPreviousData,
    });
    const report = reportQuery.data;

    const rows = useMemo(() => {
        if (!report) return [];
        const ticket = filters.ticket.trim();
        return report.rows.filter(
            (row) =>
                (filters.wasteTypeId === ALL || row.wasteTypeIds.includes(filters.wasteTypeId)) &&
                (filters.generatorId === ALL || row.generatorIds.includes(filters.generatorId)) &&
                (filters.plate === ALL || row.plate === filters.plate) &&
                (!ticket || String(row.ticketNumber ?? '').includes(ticket)),
        );
    }, [report, filters]);

    const totals = useMemo(() => {
        let requested = 0;
        let net = 0;
        let difference = 0;
        for (const row of rows) {
            requested += row.requestedKg ?? 0;
            net += row.netWeight ?? 0;
            difference += row.differenceKg ?? 0;
        }
        return {
            tickets: rows.length,
            requested: Math.round(requested * 100) / 100,
            net: Math.round(net * 100) / 100,
            difference: Math.round(difference * 100) / 100,
        };
    }, [rows]);

    const hasFilters =
        filters.wasteTypeId !== ALL || filters.generatorId !== ALL || filters.plate !== ALL || filters.ticket !== '';
    const setFilter = (key: keyof Filters) => (value: string) => setFilters((current) => ({ ...current, [key]: value }));
    const changeRange = (value: DateRangeValue) => {
        if (value.from) setRange({ from: value.from, to: value.to ?? value.from });
    };

    const error = organizationsQuery.error ?? reportQuery.error;
    const isPending = organizationsQuery.isPending || (!!organizationId && reportQuery.isPending);

    return (
        <div className="flex w-full flex-col gap-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex flex-col gap-1">
                    <h1 className="text-2xl font-semibold text-foreground">Informe de pesajes</h1>
                    <p className="text-sm text-muted-foreground">
                        Ingresos {terms.parkTo} de tus {terms.items}: pesos, diferencias frente a lo solicitado y novedades.
                    </p>
                </div>
                {organizations && organizations.length > 1 && organization && (
                    <Select value={organization.organizationId} onValueChange={setSelectedOrganizationId}>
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
            </div>

            <section className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4" aria-label="Filtros">
                <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-medium text-foreground">Filtros</h2>
                    {hasFilters && (
                        <Button variant="ghost" size="sm" className="h-7" onClick={() => setFilters(EMPTY_FILTERS)}>
                            <X />
                            Limpiar
                        </Button>
                    )}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))_minmax(0,0.8fr)]">
                    <FilterField label="Periodo" htmlFor="report-range">
                        <DateRangePicker id="report-range" value={range} onChange={changeRange} className="w-full" />
                    </FilterField>
                    <FilterField label={terms.reportItemFilter}>
                        <FilterSelect
                            label={terms.reportItemFilter}
                            value={filters.wasteTypeId}
                            onChange={setFilter('wasteTypeId')}
                            options={(report?.wasteTypes ?? []).map((item) => ({ value: item.id, label: item.name }))}
                        />
                    </FilterField>
                    <FilterField label="Generador">
                        <FilterSelect
                            label="Generador"
                            value={filters.generatorId}
                            onChange={setFilter('generatorId')}
                            options={(report?.generators ?? []).map((item) => ({ value: item.id, label: item.name }))}
                        />
                    </FilterField>
                    <FilterField label="Vehículo">
                        <FilterSelect
                            label="Vehículo"
                            value={filters.plate}
                            onChange={setFilter('plate')}
                            options={(report?.plates ?? []).map((plate) => ({ value: plate, label: plate }))}
                        />
                    </FilterField>
                    <FilterField label="N.º de ticket" htmlFor="report-ticket">
                        <div className="relative">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                id="report-ticket"
                                value={filters.ticket}
                                onChange={(event) => setFilter('ticket')(event.target.value.replace(/\D/g, ''))}
                                placeholder="Buscar"
                                inputMode="numeric"
                                className="pl-8"
                            />
                        </div>
                    </FilterField>
                </div>
            </section>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudo cargar el informe.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending ? (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-3">
                        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                            {Array.from({ length: 4 }, (_, index) => (
                                <Skeleton key={index} className="h-16 rounded-lg" />
                            ))}
                        </div>
                        <Skeleton className="h-10 w-full rounded-lg" />
                        <Skeleton className="h-16 w-full rounded-lg" />
                        <Skeleton className="h-16 w-full rounded-lg" />
                    </div>
                </OfflineOrSkeleton>
            ) : (
                report && (
                    <>
                        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                            <Stat label="Tickets" value={String(totals.tickets)} />
                            <Stat label="Cantidad solicitada" value={formatWeightKg(totals.requested)} />
                            <Stat label="Peso neto recibido" value={formatWeightKg(totals.net)} />
                            <Stat
                                label="Diferencia"
                                value={`${totals.difference > 0 ? '+' : ''}${formatWeightKg(totals.difference)}`}
                                tone={totals.difference < 0 ? 'negative' : totals.difference > 0 ? 'positive' : undefined}
                            />
                        </div>
                        <PortalWeighingReportTable rows={rows} organizationId={organizationId} />
                    </>
                )
            )}
        </div>
    );
}
