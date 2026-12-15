import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    WASTE_REQUEST_DEFAULT_CLOSE_TOLERANCE_PERCENT,
    WASTE_REQUEST_MAX_CLOSE_TOLERANCE_PERCENT,
    type UpdateWasteRequestNotificationSettings,
} from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { OnlineButton } from '@/components/OnlineButton';

export const wasteRequestCloseToleranceQueryKey = [
    'waste-request-notification-settings',
] as const;

export function WasteRequestCloseToleranceForm({
    settings,
}: {
    settings: UpdateWasteRequestNotificationSettings;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [toleranceText, setToleranceText] = useState(
        String(settings.closeTolerancePercent ?? WASTE_REQUEST_DEFAULT_CLOSE_TOLERANCE_PERCENT).replace('.', ','),
    );
    const tolerance = Number(toleranceText.trim().replace(',', '.'));
    const toleranceError =
        toleranceText.trim() === '' || !Number.isFinite(tolerance)
            ? 'Ingresa el porcentaje de tolerancia.'
            : tolerance < 0 || tolerance > WASTE_REQUEST_MAX_CLOSE_TOLERANCE_PERCENT
              ? `La tolerancia debe estar entre 0 y ${WASTE_REQUEST_MAX_CLOSE_TOLERANCE_PERCENT} %.`
              : null;

    const save = useMutation({
        mutationFn: () =>
            apiClient.patch<UpdateWasteRequestNotificationSettings>(
                '/api/orders/notification-settings',
                {
                    commercialEmails: settings.commercialEmails,
                    accountingEmails: settings.accountingEmails,
                    closeTolerancePercent: tolerance,
                } satisfies UpdateWasteRequestNotificationSettings,
            ),
        onSuccess: async () => {
            toast.success('Tolerancia de cierre actualizada.');
            await queryClient.invalidateQueries({
                queryKey: wasteRequestCloseToleranceQueryKey,
            });
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (toleranceError) return;
        save.mutate();
    }

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {save.error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(save.error as ApiError).message ?? 'No se pudo guardar la tolerancia.'}
                    </AlertDescription>
                </Alert>
            )}
            <div className="grid gap-2">
                <Label htmlFor="close-tolerance-percent">Tolerancia para sugerir cierre (%)</Label>
                <Input
                    id="close-tolerance-percent"
                    inputMode="decimal"
                    className="max-w-32"
                    value={toleranceText}
                    onChange={(e) => setToleranceText(e.target.value)}
                    aria-invalid={!!toleranceError}
                    aria-describedby="close-tolerance-percent-hint"
                />
                <p
                    id="close-tolerance-percent-hint"
                    className={toleranceError ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}
                >
                    {toleranceError ??
                        'Cuando lo llevado llegue a lo solicitado menos este porcentaje, se avisa a comercial para cerrar la solicitud.'}
                </p>
            </div>
            <div className="flex justify-end">
                <OnlineButton type="submit" disabled={save.isPending || !isOnline || !!toleranceError}>
                    {save.isPending ? 'Guardando…' : 'Guardar'}
                </OnlineButton>
            </div>
        </form>
    );
}
