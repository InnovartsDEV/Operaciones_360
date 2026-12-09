export { schedulingKeys } from './api/query-keys';
export {
    useVehicles,
    useVehicle,
    vehicleDocumentUrl,
    useUploadVehicleDocument,
    useDeleteVehicleDocument,
    useActiveVehicles,
    useDrivers,
    useDriverCrewMembers,
    useTransportationCompanies,
    useVehicleAssignments,
    useFixedRoutes,
    useAssignedDrivers,
    useRouteScheduleWeek,
    useRouteScheduleWeeks,
    useScheduleServices,
    useServiceDetail,
    type ScheduleServicesParams,
    type ScheduleWeekDay,
    usePlannedRoute,
    useVehicleAvailability,
    type VehicleAvailabilityParams,
} from './api/hooks';

export { VehicleForm } from './components/VehicleForm';
export { VehicleFilters } from './components/VehicleFilters';
export { VehicleCard } from './components/VehicleCard';
export { VehicleCardsPagination } from './components/VehicleCardsPagination';
export { VehicleTypeSummary } from './components/VehicleTypeSummary';
export { DriverForm } from './components/DriverForm';
export { CreateDriverButton } from './components/CreateDriverButton';
export { DriverPortalAccessForm } from './components/DriverPortalAccessForm';
export { DriverCrewMemberForm } from './components/DriverCrewMemberForm';
export { CrewEditor } from './components/CrewEditor';
export { TransportationCompanyForm } from './components/TransportationCompanyForm';
export { VehicleAssignmentsDialog } from './components/VehicleAssignmentsDialog';
export { VehicleAvailabilityDialog } from './components/VehicleAvailabilityDialog';
export { VehicleDetailDialog } from './components/VehicleDetailDialog';
export { FixedRouteForm } from './components/FixedRouteForm';
export { ScheduledServiceForm } from './components/ScheduledServiceForm';
export { WasteTypeChips } from './components/WasteTypeChips';
export { ScheduledServiceEditForm } from './components/ScheduledServiceEditForm';
export { isServiceEditable } from './lib/service-origin';
export { ScheduledServiceResultForm } from './components/ScheduledServiceResultForm';
export { FixedRouteCard } from './components/FixedRouteCard';
export { ScheduleRowActions } from './components/ScheduleRowActions';
export { ServiceTypeBadge } from './components/ServiceTypeBadge';
export { VehicleDocsBadge } from './components/VehicleDocsBadge';
export { SchedulePriorityDialog } from './components/SchedulePriorityDialog';
export {
    ScheduleReassignVehicleDialog,
    type ReassignVehicleInput,
} from './components/ScheduleReassignVehicleDialog';
export { ScheduleServiceDetailDialog } from './components/ScheduleServiceDetailDialog';
export { ScheduleOverdueBadge } from './components/OverdueBadge';
export { RescheduledBadge } from './components/RescheduledBadge';
export { SCHEDULE_PAGE_SIZES } from './lib/schedule-filters';
export { buildLocalScheduleRows, weeksForRange } from './lib/schedule-local';
export {
    scheduleServiceTitle,
    PRIORITY_BADGE_CLASS,
    PRIORITY_LABEL,
    SOURCE_LABEL,
    STATUS_BADGE_CLASS,
    STATUS_LABEL,
    STATUS_OPTIONS,
} from './lib/schedule-labels';
export { routeColor, routeStrokeClass } from './lib/route-colors';
export { assignmentToast } from './lib/assignment-toast';
export {
    schedulingMutationKeys,
    registerSchedulingMutationDefaults,
    type ExcludeServiceVariables,
    type CancelServiceVariables,
    type ReassignVehicleVariables,
    type UpdatePriorityVariables,
    type ToggleFixedRouteActiveVariables,
} from './api/mutations';
