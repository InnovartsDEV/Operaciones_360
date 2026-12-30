import { statusBadgeClass } from '@/lib/tone-colors';
import { vehicleLabel } from '@repo/shared';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Driver, Vehicle, VehicleAssignment } from '@repo/shared';
import { AlertCircle, X } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '@/lib/api-client';
import { usePermissions } from '@/lib/permissions';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { schedulingKeys } from '../api/query-keys';
import { assignmentToast } from '../lib/assignment-toast';

export function VehicleAssignmentsDialog({
    vehicle,
    assignments,
    drivers,
    onClose,
}: {
    vehicle: Vehicle;
    assignments: VehicleAssignment[];
    drivers?: Driver[];
    onClose: () => void;
}) {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const [selectedDriverId, setSelectedDriverId] = useState('');

    const vehicleAssignments = assignments.filter((a) => a.vehicleId === vehicle.id);
    const assignedDriverIds = new Set(vehicleAssignments.map((a) => a.driverId));
    const driverById = new Map((drivers ?? []).map((d) => [d.id, d]));
    const available = (drivers ?? []).filter((d) => !assignedDriverIds.has(d.id));

    const invalidate = () =>
        queryClient.invalidateQueries({ queryKey: schedulingKeys.vehicleAssignments() });

    const assign = useMutation({
        mutationFn: (driverId: string) =>
            apiClient.postWithMeta<VehicleAssignment>('/api/vehicle-assignments', {
                driverId,
                vehicleId: vehicle.id,
            }),
        onSuccess: async ({ meta }) => {
            assignmentToast('Conductor asignado.', meta?.notification);
            setSelectedDriverId('');
            await invalidate();
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo asignar el conductor.');
        },
    });

    const unassign = useMutation({
        mutationFn: (id: string) => apiClient.deleteWithMeta<VehicleAssignment>(`/api/vehicle-assignments/${id}`),
        onSuccess: async ({ meta }) => {
            assignmentToast('Conductor removido.', meta?.notification);
            await invalidate();
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo quitar el conductor.');
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
            apiClient.patchWithMeta<VehicleAssignment>(`/api/vehicle-assignments/${id}/active`, { isActive }),
        onSuccess: async ({ data, meta }) => {
            assignmentToast(data.isActive ? 'Asignación activada.' : 'Asignación desactivada.', meta?.notification);
            await invalidate();
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    return (
        <ResponsiveDialog open onOpenChange={(open) => !open && onClose()}>
            <ResponsiveDialogContent size="form">
                <DialogHeader>
                    <DialogTitle>Conductores asignados</DialogTitle>
                    <DialogDescription>
                        Conductores asignados a {vehicleLabel(vehicle)}
                        {vehicle.name ? ` · ${vehicle.name}` : ''}.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex flex-col gap-3">
                    {can('vehicleAssignment', 'create') && (
                        <div className="flex items-center gap-2">
                            <Select value={selectedDriverId} onValueChange={setSelectedDriverId}>
                                <SelectTrigger className="flex-1">
                                    <SelectValue placeholder="Selecciona un conductor" />
                                </SelectTrigger>
                                <SelectContent>
                                    {available.map((driver) => (
                                        <SelectItem key={driver.id} value={driver.id}>
                                            {driver.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Button
                                type="button"
                                disabled={!selectedDriverId || assign.isPending}
                                onClick={() => selectedDriverId && assign.mutate(selectedDriverId)}
                            >
                                Asignar
                            </Button>
                        </div>
                    )}

                    {assign.error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(assign.error as ApiError).message ?? 'No se pudo asignar.'}
                            </AlertDescription>
                        </Alert>
                    )}

                    <div className="flex flex-col gap-1.5">
                        {vehicleAssignments.length > 0 ? (
                            vehicleAssignments.map((assignment) => {
                                const driver = driverById.get(assignment.driverId);
                                return (
                                    <div
                                        key={assignment.id}
                                        className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2"
                                    >
                                        <span className="text-sm">{driver?.name ?? 'Conductor eliminado'}</span>
                                        <div className="flex items-center gap-1">
                                            {can('vehicleAssignment', 'toggleActive') ? (
                                                <Badge variant="outline" className={statusBadgeClass(assignment.isActive)} asChild>
                                                    <button
                                                        type="button"
                                                        disabled={toggleActive.isPending}
                                                        onClick={() =>
                                                            toggleActive.mutate({
                                                                id: assignment.id,
                                                                isActive: !assignment.isActive,
                                                            })
                                                        }
                                                    >
                                                        {assignment.isActive ? 'Activa' : 'Inactiva'}
                                                    </button>
                                                </Badge>
                                            ) : (
                                                <Badge variant="outline" className={statusBadgeClass(assignment.isActive)}>
                                                    {assignment.isActive ? 'Activa' : 'Inactiva'}
                                                </Badge>
                                            )}
                                            {can('vehicleAssignment', 'delete') && (
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon-sm"
                                                    disabled={unassign.isPending}
                                                    onClick={() => unassign.mutate(assignment.id)}
                                                >
                                                    <X />
                                                    <span className="sr-only">Quitar</span>
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })
                        ) : (
                            <p className="py-4 text-center text-sm text-muted-foreground">
                                No hay conductores asignados a este vehículo.
                            </p>
                        )}
                    </div>
                </div>

                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onClose}>
                        Cerrar
                    </Button>
                </DialogFooter>
            </ResponsiveDialogContent>
        </ResponsiveDialog>
    );
}
