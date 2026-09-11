import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UpdateWasteRequestNotificationSettings } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { Alert, AlertDescription } from '../ui/alert';
import { useOnlineStatus } from '../../hooks/use-online-status';

export const wasteRequestNotificationSettingsQueryKey = [
    'waste-request-notification-settings',
] as const;

function parseEmails(value: string): string[] {
    return value
        .split(/[\n,]/)
        .map((email) => email.trim())
        .filter(Boolean);
}

export function WasteRequestNotificationSettingsForm({
    settings,
}: {
    settings: UpdateWasteRequestNotificationSettings;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [commercialText, setCommercialText] = useState(settings.commercialEmails.join('\n'));
    const [accountingText, setAccountingText] = useState(settings.accountingEmails.join('\n'));
    const [quoteTokenTtlDays, setQuoteTokenTtlDays] = useState(settings.quoteTokenTtlDays);

    const save = useMutation({
        mutationFn: () =>
            apiClient.patch<UpdateWasteRequestNotificationSettings>(
                '/api/waste-requests/notification-settings',
                {
                    commercialEmails: parseEmails(commercialText),
                    accountingEmails: parseEmails(accountingText),
                    quoteTokenTtlDays,
                } satisfies UpdateWasteRequestNotificationSettings,
            ),
        onSuccess: async () => {
            toast.success('Correos de notificación actualizados.');
            await queryClient.invalidateQueries({
                queryKey: wasteRequestNotificationSettingsQueryKey,
            });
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
                <Label htmlFor="commercial-emails">Correos de comercial</Label>
                <Textarea
                    id="commercial-emails"
                    rows={3}
                    placeholder="uno@empresa.com&#10;otro@empresa.com"
                    value={commercialText}
                    onChange={(e) => setCommercialText(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">Uno por línea o separados por coma.</p>
            </div>
            <div className="grid gap-2">
                <Label htmlFor="accounting-emails">Correos de contabilidad</Label>
                <Textarea
                    id="accounting-emails"
                    rows={3}
                    placeholder="uno@empresa.com&#10;otro@empresa.com"
                    value={accountingText}
                    onChange={(e) => setAccountingText(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">Uno por línea o separados por coma.</p>
            </div>
            <div className="grid gap-2">
                <Label htmlFor="quote-token-ttl-days">Vigencia del enlace de cotización (días)</Label>
                <Input
                    id="quote-token-ttl-days"
                    type="number"
                    min={1}
                    max={90}
                    value={quoteTokenTtlDays}
                    onChange={(e) => setQuoteTokenTtlDays(Number(e.target.value) || 1)}
                    className="max-w-32"
                />
                <p className="text-xs text-muted-foreground">
                    Días que el cliente tiene para ver y responder una cotización desde el enlace público, sin iniciar sesión.
                </p>
            </div>
            <div className="flex justify-end">
                <Button type="submit" disabled={save.isPending || !isOnline}>
                    {save.isPending ? 'Guardando…' : 'Guardar'}
                </Button>
            </div>
        </form>
    );
}
