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
    type ScheduleWeekDay,
    usePlannedRoute,
    useVehicleAvailability,
    type VehicleAvailabilityParams,
} from './api/hooks';

export { VehicleForm } from './components/VehicleForm';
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
export { ScheduledServiceResultForm } from './components/ScheduledServiceResultForm';
export { FixedRouteCard } from './components/FixedRouteCard';
export { ServiceChip } from './components/ScheduleChips';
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
