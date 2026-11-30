import {
    keepPreviousData,
    useInfiniteQuery,
    useMutation,
    useQueries,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';
import { toast } from 'sonner';
import type {
    FleetSettings,
    ClientWasteTypeOption,
    Driver,
    DriverCrewMember,
    FixedRoute,
    FixedRouteWasteTypeOptions,
    PlannedRoute,
    ScheduleOutOfContractStop,
    ScheduledService,
    ScheduledServicePriority,
    ScheduledServiceSource,
    ScheduledServiceStatus,
    ScheduledServiceWeighingInfo,
    ScheduleServiceDetail,
    ScheduleServicesPage,
    TransportationCompany,
    Vehicle,
    VehicleAssignment,
    VehicleAvailability,
    VehicleDocumentType,
    VehicleRegistrationCardOcrResult,
    SaveVehicleTechnicalSheet,
    VehicleTechnicalSheetView,
} from '@repo/shared';
import { apiClient, type ApiError } from '@/lib/api-client';
import { buildVehicleDocumentForm, type VehicleDocumentUploadInput } from '@/lib/vehicle-documents';
import { STALE } from '@/lib/query-config';
import { schedulingKeys } from './query-keys';

export function useFleetSettings() {
    return useQuery({
        queryKey: schedulingKeys.fleetSettings(),
        queryFn: () => apiClient.get<FleetSettings>('/api/organization/fleet-settings'),
        staleTime: STALE.reference,
    });
}

export function useVehicles() {
    return useQuery({
        queryKey: schedulingKeys.vehicles(),
        queryFn: () => apiClient.get<Vehicle[]>('/api/vehicles'),
        staleTime: STALE.operational,
    });
}

export function useVehicle(id: string, placeholder?: Vehicle) {
    return useQuery({
        queryKey: schedulingKeys.vehicle(id),
        queryFn: () => apiClient.get<Vehicle>(`/api/vehicles/${id}`),
        placeholderData: placeholder,
        enabled: !!id,
    });
}

export function vehicleDocumentUrl(vehicleId: string, type: VehicleDocumentType) {
    return `${import.meta.env.VITE_API_URL}/api/vehicles/${vehicleId}/documents/${type}/file`;
}

export function useUploadVehicleDocument(vehicleId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ type, ...input }: VehicleDocumentUploadInput & { type: VehicleDocumentType }) =>
            apiClient.postForm<unknown>(
                `/api/vehicles/${vehicleId}/documents/${type}`,
                buildVehicleDocumentForm(input),
            ),
        onSuccess: async () => {
            toast.success('Documento cargado.');
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.vehicles() });
        },
    });
}

export function useDeleteVehicleDocument(vehicleId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (type: VehicleDocumentType) =>
            apiClient.delete<unknown>(`/api/vehicles/${vehicleId}/documents/${type}`),
        onSuccess: async () => {
            toast.success('Documento eliminado.');
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.vehicles() });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo eliminar el documento.');
        },
    });
}

export function vehicleTechnicalSheetCardUrl(vehicleId: string) {
    return `${import.meta.env.VITE_API_URL}/api/vehicles/${vehicleId}/technical-sheet/card`;
}

export function useVehicleTechnicalSheet(vehicleId: string, enabled = true) {
    return useQuery({
        queryKey: schedulingKeys.vehicleTechnicalSheet(vehicleId),
        queryFn: () => apiClient.get<VehicleTechnicalSheetView | null>(`/api/vehicles/${vehicleId}/technical-sheet`),
        enabled: enabled && !!vehicleId,
    });
}

export function useSaveVehicleTechnicalSheet(vehicleId: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ data, card }: { data: SaveVehicleTechnicalSheet; card: File | null }) => {
            const formData = new FormData();
            formData.append('data', JSON.stringify(data));
            if (card) formData.append('card', card);
            return apiClient.putForm<VehicleTechnicalSheetView>(
                `/api/vehicles/${vehicleId}/technical-sheet`,
                formData,
            );
        },
        onSuccess: (sheet) => {
            queryClient.setQueryData(schedulingKeys.vehicleTechnicalSheet(vehicleId), sheet);
            toast.success('Hoja de vida guardada.');
        },
    });
}

export function useScanVehicleRegistrationCard() {
    return useMutation({
        mutationFn: (images: File[]) => {
            const formData = new FormData();
            for (const image of images) formData.append('files', image);
            return apiClient.postForm<VehicleRegistrationCardOcrResult>(
                '/api/ai/ocr/vehicle-registration-card',
                formData,
            );
        },
    });
}

export function useActiveVehicles() {
    const query = useVehicles();
    return { ...query, data: query.data?.filter((v) => v.isActive) };
}

export function useDrivers() {
    return useQuery({
        queryKey: schedulingKeys.drivers(),
        queryFn: () => apiClient.get<Driver[]>('/api/drivers'),
        staleTime: STALE.operational,
    });
}

export function useDriverCrewMembers() {
    return useQuery({
        queryKey: schedulingKeys.driverCrewMembers(),
        queryFn: () => apiClient.get<DriverCrewMember[]>('/api/driver-crew-members'),
        staleTime: STALE.operational,
    });
}

export function useTransportationCompanies() {
    return useQuery({
        queryKey: schedulingKeys.transportationCompanies(),
        queryFn: () => apiClient.get<TransportationCompany[]>('/api/transportation-companies'),
        staleTime: STALE.operational,
    });
}

export function useVehicleAssignments() {
    return useQuery({
        queryKey: schedulingKeys.vehicleAssignments(),
        queryFn: () => apiClient.get<VehicleAssignment[]>('/api/vehicle-assignments'),
        staleTime: STALE.operational,
    });
}

export function useFixedRoutes() {
    return useQuery({
        queryKey: schedulingKeys.fixedRoutes(),
        queryFn: () => apiClient.get<FixedRoute[]>('/api/fixed-routes'),
    });
}

/** Active drivers assigned to a vehicle — joins vehicle-assignments with drivers. */
export function useAssignedDrivers(vehicleId: string) {
    const assignments = useVehicleAssignments();
    const drivers = useDrivers();
    const driverById = new Map((drivers.data ?? []).map((d) => [d.id, d]));
    const assignedDrivers = (assignments.data ?? [])
        .filter((a) => a.vehicleId === vehicleId && a.isActive)
        .map((a) => driverById.get(a.driverId))
        .filter((d): d is Driver => !!d);
    return { assignedDrivers, isPending: assignments.isPending || drivers.isPending };
}

export type ScheduleWeekDay = {
    date: string;
    services: ScheduledService[];
    outOfContract?: ScheduleOutOfContractStop[];
};

export function useRouteScheduleWeek(startIso: string) {
    return useQuery({
        queryKey: schedulingKeys.routeScheduleWeek(startIso),
        queryFn: () =>
            apiClient.get<ScheduleWeekDay[]>(`/api/route-schedule/week?start=${startIso}`),
    });
}

export function useRouteScheduleWeeks(starts: string[], enabled: boolean) {
    return useQueries({
        queries: starts.map((start) => ({
            queryKey: schedulingKeys.routeScheduleWeek(start),
            queryFn: () =>
                apiClient.get<ScheduleWeekDay[]>(`/api/route-schedule/week?start=${start}`),
            enabled,
            staleTime: STALE.operational,
        })),
    });
}

export type ScheduleServicesParams = {
    from: string;
    end?: string;
    vehicleId?: string;
    driverId?: string;
    status?: ScheduledServiceStatus[];
    priority?: ScheduledServicePriority[];
    source?: ScheduledServiceSource;
    search?: string;
    overdue?: boolean;
    limit: number;
    offset: number;
};

function scheduleServicesQueryString(params: ScheduleServicesParams): string {
    const query = new URLSearchParams({
        from: params.from,
        limit: String(params.limit),
        offset: String(params.offset),
    });
    if (params.end && params.end !== params.from) query.set('end', params.end);
    if (params.vehicleId) query.set('vehicleId', params.vehicleId);
    if (params.driverId) query.set('driverId', params.driverId);
    if (params.status?.length) query.set('status', params.status.join(','));
    if (params.priority?.length) query.set('priority', params.priority.join(','));
    if (params.source) query.set('source', params.source);
    if (params.search?.trim()) query.set('search', params.search.trim());
    if (params.overdue) query.set('overdue', 'true');
    return query.toString();
}

export function useScheduleServices(params: ScheduleServicesParams, enabled: boolean) {
    return useQuery({
        queryKey: schedulingKeys.routeScheduleServices(params),
        queryFn: () =>
            apiClient.get<ScheduleServicesPage>(`/api/route-schedule/services?${scheduleServicesQueryString(params)}`),
        enabled,
        placeholderData: keepPreviousData,
        staleTime: STALE.transactional,
    });
}

export function useServiceDetail(serviceId: string, enabled: boolean) {
    return useQuery({
        queryKey: schedulingKeys.routeScheduleDetail(serviceId),
        queryFn: () => apiClient.get<ScheduleServiceDetail>(`/api/route-schedule/services/${serviceId}/detail`),
        enabled,
        staleTime: STALE.transactional,
    });
}

export function usePlannedRoute(date: string, vehicleId: string | null, enabled: boolean) {
    return useQuery({
        queryKey: schedulingKeys.plannedRoute(date, vehicleId ?? ''),
        queryFn: () =>
            apiClient.get<PlannedRoute>(
                `/api/route-schedule/planned-stops?date=${date}&vehicleId=${encodeURIComponent(vehicleId!)}`,
            ),
        enabled: enabled && !!vehicleId && !!date,
    });
}

export type VehicleAvailabilityParams = {
    date: string;
    pickupTime?: string;
    estimatedLoad?: number;
};

export function useVehicleAvailability(vehicleId: string, params: VehicleAvailabilityParams) {
    const { date, pickupTime, estimatedLoad } = params;
    return useQuery({
        queryKey: schedulingKeys.vehicleAvailability(
            vehicleId,
            date,
            pickupTime,
            estimatedLoad,
        ),
        queryFn: () => {
            const qs = [`date=${date}`];
            if (pickupTime) qs.push(`pickupTime=${pickupTime}`);
            if (estimatedLoad) qs.push(`estimatedLoad=${estimatedLoad}`);
            return apiClient.get<VehicleAvailability>(
                `/api/vehicles/${vehicleId}/availability?${qs.join('&')}`,
            );
        },
        enabled: !!vehicleId && !!date,
    });
}

export function useServiceWeighingInfo(serviceId: string, enabled = true) {
    return useQuery({
        queryKey: schedulingKeys.serviceWeighingInfo(serviceId),
        queryFn: () =>
            apiClient.get<ScheduledServiceWeighingInfo | null>(
                `/api/weighing/services/${encodeURIComponent(serviceId)}/weighing-info`,
            ),
        enabled: enabled && !!serviceId,
        staleTime: 0,
    });
}

const FIXED_ROUTE_WASTE_TYPES_PAGE_SIZE = 50;

function fixedRouteWasteTypesPath(clientId: string, date: string, params: Record<string, string>) {
    const query = new URLSearchParams({ clientId, date, ...params });
    return `/api/fixed-routes/client-waste-types?${query.toString()}`;
}

function fixedRouteWasteTypeSelectionQuery(clientId: string, date: string, ids: string[]) {
    const sortedIds = [...ids].sort();
    return {
        queryKey: [...schedulingKeys.fixedRouteWasteTypes(clientId, date), 'selection', sortedIds] as const,
        queryFn: () =>
            apiClient.get<FixedRouteWasteTypeOptions>(
                fixedRouteWasteTypesPath(clientId, date, { ids: sortedIds.join(',') }),
            ),
        enabled: !!clientId && !!date,
        staleTime: STALE.operational,
        placeholderData: keepPreviousData,
    };
}

export function useFixedRouteWasteTypeSelection(clientId: string, date: string, ids: string[]) {
    return useQuery(fixedRouteWasteTypeSelectionQuery(clientId, date, ids));
}

export function useFixedRouteWasteTypePages(clientId: string, date: string, search: string, enabled: boolean) {
    return useInfiniteQuery({
        queryKey: [...schedulingKeys.fixedRouteWasteTypes(clientId, date), 'list', search] as const,
        queryFn: ({ pageParam }) =>
            apiClient.get<FixedRouteWasteTypeOptions>(
                fixedRouteWasteTypesPath(clientId, date, {
                    search,
                    offset: String(pageParam),
                    limit: String(FIXED_ROUTE_WASTE_TYPES_PAGE_SIZE),
                }),
            ),
        initialPageParam: 0,
        getNextPageParam: (lastPage, pages) => {
            const loaded = pages.reduce((count, page) => count + page.items.length, 0);
            return loaded < lastPage.total && lastPage.items.length > 0 ? loaded : undefined;
        },
        enabled: enabled && !!clientId && !!date,
        staleTime: STALE.operational,
        placeholderData: keepPreviousData,
    });
}

export function useFixedRouteWasteTypeSelectionByClient(
    stops: { clientId: string; wasteTypeIds: string[] }[],
    date: string,
) {
    return useQueries({
        queries: stops.map((stop) => fixedRouteWasteTypeSelectionQuery(stop.clientId, date, stop.wasteTypeIds)),
        combine: (results) => ({
            loaded: results.every((result) => result.isSuccess && !result.isPlaceholderData),
            byClient: Object.fromEntries(
                stops.map((stop, index) => [stop.clientId, results[index]?.data?.items ?? []]),
            ),
        }),
    });
}

export function useClientWasteTypes(clientId: string, serviceDate: string) {
    return useQuery({
        queryKey: schedulingKeys.clientWasteTypes(clientId, serviceDate),
        queryFn: () =>
            apiClient.get<ClientWasteTypeOption[]>(
                `/api/scheduled-services/client-waste-types?clientId=${encodeURIComponent(clientId)}&serviceDate=${serviceDate}`,
            ),
        enabled: !!clientId && !!serviceDate,
        staleTime: STALE.operational,
    });
}
