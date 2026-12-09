import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Power, PowerOff } from 'lucide-react';
import { toast } from 'sonner';
import type { ApiError } from '../../../../lib/api-client';
import { usePermissions } from '../../../../lib/permissions';
import { updateWeighingSettings, weighingSettingsQueryKey, weighingSettingsQueryOptions } from '../../../../lib/weighing';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { cn } from '../../../../lib/utils';
import { Button } from '../../../../components/ui/button';
import { Skeleton } from '../../../../components/ui/skeleton';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '../../../../components/ui/alert-dialog';

export function WeighingActivationPanel() {
    const queryClient = useQueryClient();
    const isOnline = useOnlineStatus();
    const { can } = usePermissions();
    const canToggle = can('organization', 'update');
    const [confirming, setConfirming] = useState(false);
    const { data: settings, isPending } = useQuery(weighingSettingsQueryOptions());

    const toggle = useMutation({
        mutationFn: (enabled: boolean) => updateWeighingSettings({ enabled }),
        onSuccess: (next) => {
            queryClient.setQueryData(weighingSettingsQueryKey, next);
            toast.success(next.enabled ? 'Pesaje en báscula activado.' : 'Pesaje en báscula desactivado.');
            setConfirming(false);
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo actualizar el pesaje en báscula.');
        },
    });

    if (isPending) return <Skeleton className="h-16 w-full rounded-lg" />;
    if (!settings) return null;

    const enabled = settings.enabled;

    return (
        <>
            <section
                aria-label="Estado del pesaje en báscula"
                className={cn(
                    'flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between',
                    enabled ? 'border-border bg-card' : 'border-amber-500/35 bg-amber-500/10',
                )}
            >
                <div className="flex min-w-0 flex-col gap-0.5">
                    <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                        <span
                            aria-hidden="true"
                            className={cn('size-2 shrink-0 rounded-full', enabled ? 'bg-emerald-500' : 'bg-amber-500')}
                        />
                        {enabled ? 'Pesaje en báscula activo' : 'Pesaje en báscula desactivado'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                        {enabled
                            ? 'Al registrar la recolección, los servicios quedan pendientes de ingreso y el conductor recibe el aviso de ir al sitio de disposición final.'
                            : 'Los servicios se completan al registrar la recolección, sin pasar por báscula. Actívalo para que los vehículos lleguen a esta pantalla.'}
                    </p>
                </div>
                {canToggle && (
                    <Button
                        type="button"
                        variant={enabled ? 'outline' : 'default'}
                        className="shrink-0"
                        disabled={!isOnline || toggle.isPending}
                        onClick={() => setConfirming(true)}
                    >
                        {enabled ? <PowerOff /> : <Power />}
                        {enabled ? 'Desactivar' : 'Activar pesaje'}
                    </Button>
                )}
            </section>

            <AlertDialog open={confirming} onOpenChange={(open) => !open && setConfirming(false)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {enabled ? '¿Desactivar el pesaje en báscula?' : '¿Activar el pesaje en báscula?'}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {enabled
                                ? 'Las próximas recolecciones se completarán sin pasar por báscula. Los servicios que ya están pendientes de ingreso siguen esperando su pesaje.'
                                : 'Desde ahora, cada recolección registrada por los conductores quedará pendiente de ingreso hasta que se registre su pesaje lleno. Los administradores no podrán completar a mano servicios en ruta o en recolección.'}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction disabled={toggle.isPending} onClick={() => toggle.mutate(!enabled)}>
                            {toggle.isPending ? 'Guardando…' : enabled ? 'Desactivar' : 'Activar'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
