import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UpdateWasteRequestNotificationSettings } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { Label } from '../../../../components/ui/label';
import { Textarea } from '../../../../components/ui/textarea';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { OnlineButton } from '@/components/OnlineButton';
import { wasteRequestCloseToleranceQueryKey } from './WasteRequestCloseToleranceForm';

function parseEmails(value: string): string[] {
    return value
        .split(/[\n,;]/)
        .map((email) => email.trim())
        .filter(Boolean);
}

export function WasteRequestNotificationEmailsForm({
    settings,
}: {
    settings: UpdateWasteRequestNotificationSettings;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [commercialText, setCommercialText] = useState(settings.commercialEmails.join('\n'));
    const [accountingText, setAccountingText] = useState(settings.accountingEmails.join('\n'));

    const save = useMutation({
        mutationFn: () =>
            apiClient.patch<UpdateWasteRequestNotificationSettings>('/api/orders/notification-settings', {
                commercialEmails: parseEmails(commercialText),
                accountingEmails: parseEmails(accountingText),
                closeTolerancePercent: settings.closeTolerancePercent,
            } satisfies UpdateWasteRequestNotificationSettings),
        onSuccess: async () => {
            toast.success('Correos de aviso actualizados.');
            await queryClient.invalidateQueries({ queryKey: wasteRequestCloseToleranceQueryKey });
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate();
    }

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {save.error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(save.error as ApiError).message ?? 'No se pudieron guardar los correos.'}
                    </AlertDescription>
                </Alert>
            )}
            <div className="grid gap-2">
                <Label htmlFor="notification-commercial-emails">Correos de comercial</Label>
                <Textarea
                    id="notification-commercial-emails"
                    rows={3}
                    placeholder="comercial@empresa.com"
                    value={commercialText}
                    onChange={(e) => setCommercialText(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">Uno por línea o separados por coma.</p>
            </div>
            <div className="grid gap-2">
                <Label htmlFor="notification-accounting-emails">Correos de contabilidad y gerencia</Label>
                <Textarea
                    id="notification-accounting-emails"
                    rows={3}
                    placeholder={'gerencia@empresa.com\ncontabilidad@empresa.com'}
                    value={accountingText}
                    onChange={(e) => setAccountingText(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">Uno por línea o separados por coma.</p>
            </div>
            <div className="flex justify-end">
                <OnlineButton type="submit" disabled={save.isPending || !isOnline}>
                    {save.isPending ? 'Guardando…' : 'Guardar'}
                </OnlineButton>
            </div>
        </form>
    );
}
