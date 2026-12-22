import { type Member, type TreatmentWithWasteTypes } from '@repo/shared';
import { X } from 'lucide-react';
import { useBusinessTerms } from '../../../../lib/business-terms';
import { useWasteTypesByIds } from '../../../tms/items/lib/waste-types';
import { WasteTypeSelect } from '../../../tms/items/components/WasteTypeSelect';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Button } from '../../../../components/ui/button';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { CLIENT_STATUS_FILTER_OPTIONS, type ClientStatusFilterValue, FILTER_ALL, REQUIRES_TRANSPORT_FILTER_OPTIONS, type RequiresTransportFilterValue, STATUS_FILTER_ALL, type StatusFilterValue } from '../lib/orders-list';

type ActiveFilter = {
    key: string;
    label: string;
    value: string;
    onRemove: () => void;
};

export function WasteRequestsListFilters({
    search,
    onSearchChange,
    statusFilter,
    statusOptions,
    onStatusFilterChange,
    treatmentFilter,
    onTreatmentFilterChange,
    treatments,
    wasteTypeFilter,
    onWasteTypeFilterChange,
    clientStatusFilter,
    onClientStatusFilterChange,
    assignedMemberFilter,
    onAssignedMemberFilterChange,
    members,
    requiresTransportFilter,
    onRequiresTransportFilterChange,
    overdueOnly,
    onOverdueOnlyChange,
    readyToCloseOnly,
    onReadyToCloseOnlyChange,
}: {
    search: string;
    onSearchChange: (value: string) => void;
    statusFilter: StatusFilterValue;
    statusOptions: { label: string; value: StatusFilterValue }[];
    onStatusFilterChange: (value: StatusFilterValue) => void;
    treatmentFilter: string;
    onTreatmentFilterChange: (value: string) => void;
    treatments: TreatmentWithWasteTypes[] | undefined;
    wasteTypeFilter: string;
    onWasteTypeFilterChange: (value: string) => void;
    clientStatusFilter: ClientStatusFilterValue;
    onClientStatusFilterChange: (value: ClientStatusFilterValue) => void;
    assignedMemberFilter: string;
    onAssignedMemberFilterChange: (value: string) => void;
    members: Member[] | undefined;
    requiresTransportFilter: RequiresTransportFilterValue;
    onRequiresTransportFilterChange: (value: RequiresTransportFilterValue) => void;
    overdueOnly: boolean;
    onOverdueOnlyChange: (value: boolean) => void;
    readyToCloseOnly: boolean;
    onReadyToCloseOnlyChange: (value: boolean) => void;
}) {
    const terms = useBusinessTerms();
    const wasteTypeLookup = useWasteTypesByIds([
        wasteTypeFilter === FILTER_ALL ? undefined : wasteTypeFilter,
    ]);

    const activeFilters: ActiveFilter[] = [];

    if (search.trim()) {
        activeFilters.push({
            key: 'search',
            label: 'Búsqueda',
            value: search.trim(),
            onRemove: () => onSearchChange(''),
        });
    }
    if (statusFilter !== STATUS_FILTER_ALL) {
        activeFilters.push({
            key: 'status',
            label: 'Estado',
            value: statusOptions.find((option) => option.value === statusFilter)?.label ?? statusFilter,
            onRemove: () => onStatusFilterChange(STATUS_FILTER_ALL),
        });
    }
    if (terms.wasteEnabled && treatmentFilter !== FILTER_ALL) {
        activeFilters.push({
            key: 'treatment',
            label: 'Tratamiento',
            value: treatments?.find((treatment) => treatment.id === treatmentFilter)?.name ?? treatmentFilter,
            onRemove: () => onTreatmentFilterChange(FILTER_ALL),
        });
    }
    if (wasteTypeFilter !== FILTER_ALL) {
        activeFilters.push({
            key: 'wasteType',
            label: `Tipo de ${terms.item}`,
            value: wasteTypeLookup.byId.get(wasteTypeFilter)?.name ?? wasteTypeFilter,
            onRemove: () => onWasteTypeFilterChange(FILTER_ALL),
        });
    }
    if (clientStatusFilter !== FILTER_ALL) {
        activeFilters.push({
            key: 'clientStatus',
            label: 'Cliente',
            value:
                CLIENT_STATUS_FILTER_OPTIONS.find((option) => option.value === clientStatusFilter)?.label ??
                clientStatusFilter,
            onRemove: () => onClientStatusFilterChange(FILTER_ALL),
        });
    }
    if (assignedMemberFilter !== FILTER_ALL) {
        activeFilters.push({
            key: 'assignedMember',
            label: 'Comercial',
            value: members?.find((member) => member.id === assignedMemberFilter)?.user.name ?? assignedMemberFilter,
            onRemove: () => onAssignedMemberFilterChange(FILTER_ALL),
        });
    }
    if (requiresTransportFilter !== FILTER_ALL) {
        activeFilters.push({
            key: 'requiresTransport',
            label: 'Requiere vehículo',
            value:
                REQUIRES_TRANSPORT_FILTER_OPTIONS.find((option) => option.value === requiresTransportFilter)?.label ??
                requiresTransportFilter,
            onRemove: () => onRequiresTransportFilterChange(FILTER_ALL),
        });
    }
    if (overdueOnly) {
        activeFilters.push({
            key: 'overdue',
            label: 'Solo atrasadas',
            value: 'Sí',
            onRemove: () => onOverdueOnlyChange(false),
        });
    }
    if (readyToCloseOnly) {
        activeFilters.push({
            key: 'readyToClose',
            label: 'Listas para cerrar',
            value: 'Sí',
            onRemove: () => onReadyToCloseOnlyChange(false),
        });
    }

    const clearAllFilters = () => {
        onSearchChange('');
        onStatusFilterChange(STATUS_FILTER_ALL);
        if (terms.wasteEnabled) onTreatmentFilterChange(FILTER_ALL);
        onWasteTypeFilterChange(FILTER_ALL);
        onClientStatusFilterChange(FILTER_ALL);
        onAssignedMemberFilterChange(FILTER_ALL);
        onRequiresTransportFilterChange(FILTER_ALL);
        onOverdueOnlyChange(false);
        onReadyToCloseOnlyChange(false);
    };

    return (
        <div className="@container w-full">
            <div className="flex flex-col gap-4 @sm:grid @sm:grid-cols-3 @sm:items-end @7xl:flex @7xl:flex-row @7xl:flex-wrap @7xl:items-end">
                <div className="grid gap-2 @sm:order-1 @sm:w-full @7xl:order-0 @7xl:w-auto @7xl:max-w-xs @7xl:grow">
                    <Label htmlFor="filter-search-list">Buscar por ID, Solicitante o Documento</Label>
                    <Input
                        id="filter-search-list"
                        value={search}
                        onChange={(e) => onSearchChange(e.target.value)}
                        placeholder="Ej. RCH-00001"
                    />
                </div>
                <div className="grid gap-2 @sm:order-4 @sm:w-full @7xl:order-0 @7xl:w-56">
                    <Label htmlFor="filter-status">Estado</Label>
                    <Select
                        value={statusFilter}
                        onValueChange={(v) => onStatusFilterChange(v as StatusFilterValue)}
                    >
                        <SelectTrigger id="filter-status" className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {statusOptions.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                    {option.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                {terms.wasteEnabled && (
                <div className="grid gap-2 @sm:order-2 @sm:w-full @7xl:order-0 @7xl:w-56">
                    <Label htmlFor="filter-treatment">Tratamiento</Label>
                    <Select value={treatmentFilter} onValueChange={onTreatmentFilterChange}>
                        <SelectTrigger id="filter-treatment" className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value={FILTER_ALL}>Todos los tratamientos</SelectItem>
                            {treatments?.map((t) => (
                                <SelectItem key={t.id} value={t.id}>
                                    {t.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                )}
                <div className="grid gap-2 @sm:order-5 @sm:w-full @7xl:order-0 @7xl:w-56">
                    <Label htmlFor="filter-waste-type">Tipo de {terms.item}</Label>
                    <WasteTypeSelect
                        id="filter-waste-type"
                        value={wasteTypeFilter === FILTER_ALL ? '' : wasteTypeFilter}
                        onChange={(id) => onWasteTypeFilterChange(id || FILTER_ALL)}
                        clearLabel={`Todos los tipos de ${terms.item}`}
                        searchPlaceholder={`Buscar tipo de ${terms.item}…`}
                        showClassification={terms.wasteEnabled}
                    />
                </div>
                <div className="grid gap-2 @sm:order-3 @sm:w-full @7xl:order-0 @7xl:w-56">
                    <Label htmlFor="filter-client-status">Cliente</Label>
                    <Select
                        value={clientStatusFilter}
                        onValueChange={(v) => onClientStatusFilterChange(v as ClientStatusFilterValue)}
                    >
                        <SelectTrigger id="filter-client-status" className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {CLIENT_STATUS_FILTER_OPTIONS.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                    {option.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid gap-2 @sm:order-6 @sm:w-full @7xl:order-0 @7xl:w-56">
                    <Label htmlFor="filter-assigned-member">Comercial</Label>
                    <Select
                        value={assignedMemberFilter}
                        onValueChange={onAssignedMemberFilterChange}
                    >
                        <SelectTrigger id="filter-assigned-member" className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value={FILTER_ALL}>Todos los comerciales</SelectItem>
                            {members?.map((m) => (
                                <SelectItem key={m.id} value={m.id}>
                                    {m.user.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid gap-2 @sm:order-7 @sm:w-full @7xl:order-0 @7xl:w-44">
                    <Label htmlFor="filter-requires-transport">Requiere vehículo</Label>
                    <Select
                        value={requiresTransportFilter}
                        onValueChange={(v) => onRequiresTransportFilterChange(v as RequiresTransportFilterValue)}
                    >
                        <SelectTrigger id="filter-requires-transport" className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {REQUIRES_TRANSPORT_FILTER_OPTIONS.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                    {option.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="flex min-h-9 items-center gap-2 px-1 @sm:order-8 @7xl:order-0">
                    <Checkbox
                        id="filter-overdue"
                        checked={overdueOnly}
                        onCheckedChange={(checked) => onOverdueOnlyChange(checked === true)}
                    />
                    <Label htmlFor="filter-overdue">Solo atrasadas</Label>
                </div>
                <div className="flex min-h-9 items-center gap-2 px-1 @sm:order-9 @7xl:order-0">
                    <Checkbox
                        id="filter-ready-to-close"
                        checked={readyToCloseOnly}
                        onCheckedChange={(checked) => onReadyToCloseOnlyChange(checked === true)}
                    />
                    <Label htmlFor="filter-ready-to-close">Listas para cerrar</Label>
                </div>
            </div>
            {activeFilters.length > 0 && (
                <div
                    role="region"
                    aria-label="Filtros aplicados"
                    className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/60 pt-3"
                >
                    {activeFilters.map((filter) => (
                        <span
                            key={filter.key}
                            className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 py-1 pl-2.5 pr-1 text-xs"
                        >
                            <span className="text-muted-foreground">{filter.label}:</span>
                            <span className="max-w-48 truncate font-medium text-foreground">{filter.value}</span>
                            <button
                                type="button"
                                onClick={filter.onRemove}
                                aria-label={`Quitar filtro ${filter.label}`}
                                className="ml-0.5 inline-flex size-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-background hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                <X className="size-3" aria-hidden="true" />
                            </button>
                        </span>
                    ))}
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={clearAllFilters}
                        className="h-7 rounded-full px-2.5 text-xs text-muted-foreground hover:text-foreground"
                    >
                        Limpiar filtros
                    </Button>
                </div>
            )}
        </div>
    );
}
