import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { ApiError } from '../../../../lib/api-client';
import { confirmTripUnload, formatWeightKg, weighingKeys } from '../../../../lib/weighing';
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

export function WeighingUnloadConfirmDialog({
    trip,
    onDone,
}: {
    trip: { id: string; plate: string } | null;
    onDone: () => void;
}) {
    const queryClient = useQueryClient();
    const confirm = useMutation({
        mutationFn: (tripId: string) => confirmTripUnload(tripId),
        onSuccess: async (updated) => {
            toast.success(`Descarga del vehículo ${updated.plate} confirmada.`, {
                description:
                    updated.netWeightMethod === 'ENTRADA_TARA'
                        ? `Pesaje finalizado con la tara del vehículo — peso neto ${formatWeightKg(updated.netWeight)}.`
                        : 'Ya puedes registrar el pesaje vacío.',
            });
            await queryClient.invalidateQueries({ queryKey: weighingKeys.all() });
            onDone();
        },
        onError: async (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo confirmar la descarga.');
            await queryClient.invalidateQueries({ queryKey: weighingKeys.all() });
            onDone();
        },
    });

    return (
        <AlertDialog open={!!trip} onOpenChange={(open) => !open && !confirm.isPending && onDone()}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>¿Confirmar la descarga en celda?</AlertDialogTitle>
                    <AlertDialogDescription>
                        El conductor no ha confirmado la descarga. ¿Confirmas que el vehículo{' '}
                        <span className="font-mono font-medium text-foreground">{trip?.plate}</span> ya descargó en
                        celda? Quedará registrado a tu nombre.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={confirm.isPending}>Cancelar</AlertDialogCancel>
                    <AlertDialogAction
                        disabled={confirm.isPending}
                        onClick={(event) => {
                            event.preventDefault();
                            if (trip) confirm.mutate(trip.id);
                        }}
                    >
                        {confirm.isPending ? 'Confirmando…' : 'Confirmar descarga'}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
