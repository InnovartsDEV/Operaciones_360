import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { disposalTripExportQuerySchema } from '@repo/shared';
import { AlertCircle, Info } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../../../lib/api-client';
import { todayInBogota } from '../../../../lib/date-only';
import { downloadWeighingExport } from '../../../../lib/weighing';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { DatePicker } from '../../../../components/ui/date-picker';
import { Label } from '../../../../components/ui/label';
import { WeighingDialogFrame } from './weighing-dialog-frame';
import { OnlineButton } from '@/components/OnlineButton';

export function WeighingExportDialog({ onDone }: { onDone: () => void }) {
    const [from, setFrom] = useState<string | null>(() => todayInBogota());
    const [to, setTo] = useState<string | null>(() => todayInBogota());

    const parsed = disposalTripExportQuerySchema.safeParse({ from: from ?? '', to: to ?? '' });
    const validationError = parsed.success
        ? null
        : !from || !to
          ? 'Selecciona las fechas "Desde" y "Hasta".'
          : parsed.error.issues[0].message;

    const download = useMutation({
        mutationFn: downloadWeighingExport,
        onSuccess: ({ empty }) => {
            if (empty) {
                toast.info('No hay viajes finalizados en el rango seleccionado');
            } else {
                toast.success('Archivo descargado');
            }
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (!parsed.success || download.isPending) return;
        download.mutate(parsed.data);
    }

    const errorMessage = validationError ?? (download.error ? (download.error as ApiError).message : null);

    return (
        <WeighingDialogFrame
            title="Exportar pesaje a Excel"
            description="Descarga los viajes finalizados del rango de fechas de servicio, con una fila por cada registro de disposición."
            onSubmit={handleSubmit}
            footer={
                <>
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <OnlineButton type="submit" disabled={!!validationError || download.isPending}>
                        {download.isPending ? 'Descargando…' : 'Descargar'}
                    </OnlineButton>
                </>
            }
        >
            <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex min-w-0 flex-col gap-1.5">
                    <Label htmlFor="weighing-export-from">Desde</Label>
                    <DatePicker
                        id="weighing-export-from"
                        value={from}
                        onChange={(value) => {
                            download.reset();
                            setFrom(value);
                        }}
                        aria-invalid={!!validationError}
                        aria-describedby={validationError ? 'weighing-export-error' : undefined}
                    />
                </div>
                <div className="flex min-w-0 flex-col gap-1.5">
                    <Label htmlFor="weighing-export-to">Hasta</Label>
                    <DatePicker
                        id="weighing-export-to"
                        value={to}
                        onChange={(value) => {
                            download.reset();
                            setTo(value);
                        }}
                        aria-invalid={!!validationError}
                        aria-describedby={validationError ? 'weighing-export-error' : undefined}
                    />
                </div>
            </div>

            {errorMessage && (
                <Alert variant="destructive" id="weighing-export-error" role="alert">
                    <AlertCircle />
                    <AlertDescription>{errorMessage}</AlertDescription>
                </Alert>
            )}

            <Alert>
                <Info />
                <AlertDescription>
                    Los pesos del viaje se repiten en cada fila del mismo viaje; no sumes la columna para obtener el
                    total.
                </AlertDescription>
            </Alert>
        </WeighingDialogFrame>
    );
}
