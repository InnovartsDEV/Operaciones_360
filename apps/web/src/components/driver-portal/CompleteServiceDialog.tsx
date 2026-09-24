import type { DriverServiceItem } from '@repo/shared';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '../ui/alert-dialog';

export function CompleteServiceDialog({
    service,
    onOpenChange,
    onConfirm,
    isPending,
}: {
    service: DriverServiceItem | null;
    onOpenChange: (open: boolean) => void;
    onConfirm: () => void;
    isPending: boolean;
}) {
    return (
        <AlertDialog open={!!service} onOpenChange={(open) => !open && !isPending && onOpenChange(open)}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>¿Marcar servicio como completado?</AlertDialogTitle>
                    <AlertDialogDescription>
                        {service?.clientName ?? service?.label ?? 'Este servicio'} quedará registrado como completado
                        con la hora actual. No podrás deshacerlo desde la app.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={isPending}>Cancelar</AlertDialogCancel>
                    <AlertDialogAction
                        disabled={isPending}
                        onClick={(event) => {
                            event.preventDefault();
                            onConfirm();
                        }}
                    >
                        {isPending ? 'Guardando…' : 'Completar'}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
