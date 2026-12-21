import { type Member, type TreatmentWithWasteTypes } from '@repo/shared';
import { useBusinessTerms } from '../../../../lib/business-terms';
import { cn } from '../../../../lib/utils';
import { WasteTypeSelect } from '../../../tms/items/components/WasteTypeSelect';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { CLIENT_STATUS_FILTER_OPTIONS, type ClientStatusFilterValue, FILTER_ALL, REQUIRES_TRANSPORT_FILTER_OPTIONS, type RequiresTransportFilterValue, STATUS_FILTER_ALL, type StatusFilterValue } from '../lib/orders-list';

const ACTIVE_FILTER_CLASS =
    'rounded-full border-red-500/30 bg-red-500/12 text-red-700 hover:bg-red-500/15 dark:border-red-400/35 dark:bg-red-400/15 dark:text-red-300';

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
    const activeFilterClass = (active: boolean) => (active ? ACTIVE_FILTER_CLASS : undefined);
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
                    className={cn(activeFilterClass(search.trim().length > 0))}
                />
            </div>
            <div className="grid gap-2 @sm:order-4 @sm:w-full @7xl:order-0 @7xl:w-56">
                <Label htmlFor="filter-status">Estado</Label>
                <Select
                    value={statusFilter}
                    onValueChange={(v) => onStatusFilterChange(v as StatusFilterValue)}
                >
                    <SelectTrigger
                        id="filter-status"
                        className={cn('w-full', activeFilterClass(statusFilter !== STATUS_FILTER_ALL))}
                    >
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
                    <SelectTrigger
                        id="filter-treatment"
                        className={cn('w-full', activeFilterClass(treatmentFilter !== FILTER_ALL))}
                    >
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
                    className={activeFilterClass(wasteTypeFilter !== FILTER_ALL)}
                />
            </div>
            <div className="grid gap-2 @sm:order-3 @sm:w-full @7xl:order-0 @7xl:w-56">
                <Label htmlFor="filter-client-status">Cliente</Label>
                <Select
                    value={clientStatusFilter}
                    onValueChange={(v) => onClientStatusFilterChange(v as ClientStatusFilterValue)}
                >
                    <SelectTrigger
                        id="filter-client-status"
                        className={cn('w-full', activeFilterClass(clientStatusFilter !== FILTER_ALL))}
                    >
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
                    <SelectTrigger
                        id="filter-assigned-member"
                        className={cn('w-full', activeFilterClass(assignedMemberFilter !== FILTER_ALL))}
                    >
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
                    <SelectTrigger
                        id="filter-requires-transport"
                        className={cn('w-full', activeFilterClass(requiresTransportFilter !== FILTER_ALL))}
                    >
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
            <div
                className={cn(
                    'flex min-h-9 items-center gap-2 border border-transparent px-1 @sm:order-8 @7xl:order-0',
                    activeFilterClass(overdueOnly),
                )}
            >
                <Checkbox
                    id="filter-overdue"
                    checked={overdueOnly}
                    onCheckedChange={(checked) => onOverdueOnlyChange(checked === true)}
                />
                <Label htmlFor="filter-overdue">Solo atrasadas</Label>
            </div>
            <div
                className={cn(
                    'flex min-h-9 items-center gap-2 border border-transparent px-1 @sm:order-9 @7xl:order-0',
                    activeFilterClass(readyToCloseOnly),
                )}
            >
                <Checkbox
                    id="filter-ready-to-close"
                    checked={readyToCloseOnly}
                    onCheckedChange={(checked) => onReadyToCloseOnlyChange(checked === true)}
                />
                <Label htmlFor="filter-ready-to-close">Listas para cerrar</Label>
            </div>
        </div>
        </div>
    );
}
