import { vehicleLabel } from '@repo/shared';
import { useState } from 'react';
import type { Vehicle } from '@repo/shared';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { todayInBogota } from '@/lib/date-only';
import { useVehicleAvailability } from '../api/hooks';

export function VehicleAvailabilityDialog({ vehicle, onClose }: { vehicle: Vehicle; onClose: () => void }) {
    const [date, setDate] = useState(todayInBogota);

    const { data: availability, isFetching } = useVehicleAvailability(vehicle.id, { date });

    return (
        <ResponsiveDialog open onOpenChange={(open) => !open && onClose()}>
            <ResponsiveDialogContent size="form">
                <DialogHeader>
                    <DialogTitle>Disponibilidad del vehículo</DialogTitle>
                    <DialogDescription>
                        {vehicleLabel(vehicle)}
                        {vehicle.name ? ` · ${vehicle.name}` : ''}.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex flex-col gap-3">
                    <div className="grid gap-2">
                        <Label htmlFor="vehicle-availability-date">Fecha</Label>
                        <Input
                            id="vehicle-availability-date"
                            type="date"
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                        />
                    </div>

                    {isFetching && (
                        <p className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Loader2 className="size-4 animate-spin" />
                            Consultando disponibilidad…
                        </p>
                    )}

                    {availability && !isFetching && (
                        <div className="flex flex-col gap-2 rounded-md border p-3 text-sm">
                            <div className="flex items-center justify-between">
                                <span className="text-muted-foreground">Capacidad disponible</span>
                                <span className="font-medium">
                                    {availability.maxCapacity === null
                                        ? 'Capacidad no configurada para este vehículo'
                                        : `${availability.remainingCapacity} / ${availability.maxCapacity}${availability.maxCapacityUnit ? ` ${availability.maxCapacityUnit}` : ''}`}
                                </span>
                            </div>

                            <div className="flex flex-col gap-1">
                                <span className="text-muted-foreground">Servicios programados ese día</span>
                                {availability.existingServices.length > 0 ? (
                                    availability.existingServices.map((s) => (
                                        <div key={s.id} className="flex items-center justify-between">
                                            <span className="flex items-center gap-2">
                                                <Badge variant="outline">
                                                    {s.source === 'AD_HOC' ? 'Exclusivo' : 'En ruta'}
                                                </Badge>
                                                {s.label}
                                            </span>
                                            <span>{s.estimatedLoad}</span>
                                        </div>
                                    ))
                                ) : (
                                    <span className="text-muted-foreground">Sin servicios programados.</span>
                                )}
                            </div>

                            {availability.hasCapacity ? (
                                <Badge variant="default" className="w-fit">
                                    Disponible para esta fecha
                                </Badge>
                            ) : (
                                <Alert variant="destructive">
                                    <AlertTriangle />
                                    <AlertDescription>
                                        Sin capacidad disponible para esta fecha.
                                    </AlertDescription>
                                </Alert>
                            )}
                        </div>
                    )}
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
