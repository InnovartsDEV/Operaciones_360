import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ticketHeaderSettingsSchema, type TicketHeaderSettings } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import type { ApiError } from '../../../../lib/api-client';
import { updateWeighingSettings, weighingSettingsQueryKey, weighingSettingsQueryOptions } from '../../../../lib/weighing';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { useOrganizationName } from '../../../../lib/organization-name';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Skeleton } from '../../../../components/ui/skeleton';

const FIELDS: { key: keyof TicketHeaderSettings; label: string; placeholder: string }[] = [
    { key: 'legalName', label: 'Razón social', placeholder: 'Empresa S.A.S.' },
    { key: 'taxId', label: 'NIT', placeholder: 'NIT 900.000.000-0' },
    { key: 'facilityName', label: 'Planta o sede', placeholder: 'Planta principal' },
    { key: 'address', label: 'Dirección', placeholder: 'Calle 1 # 2-3, Ciudad' },
    { key: 'phone', label: 'Teléfono', placeholder: 'Tel : 300 000 0000' },
];

export function TicketHeaderSettingsForm({ onDone }: { onDone: () => void }) {
    const { data: settings, isPending } = useQuery(weighingSettingsQueryOptions());

    return (
        <>
            <DialogHeader>
                <DialogTitle>Encabezado del tiquete</DialogTitle>
                <DialogDescription>
                    Datos de la empresa que se imprimen arriba del tiquete de báscula. Si dejas la razón social o el NIT
                    vacíos, se usan el nombre y el NIT de la organización.
                </DialogDescription>
            </DialogHeader>
            {isPending || !settings ? (
                <div className="flex flex-col gap-3">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                </div>
            ) : (
                <TicketHeaderFields initial={settings.ticketHeader} onDone={onDone} />
            )}
        </>
    );
}

function TicketHeaderFields({ initial, onDone }: { initial: TicketHeaderSettings; onDone: () => void }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const organizationName = useOrganizationName();
    const [values, setValues] = useState<Record<keyof TicketHeaderSettings, string>>({
        legalName: initial.legalName ?? '',
        taxId: initial.taxId ?? '',
        facilityName: initial.facilityName ?? '',
        address: initial.address ?? '',
        phone: initial.phone ?? '',
    });
    const [error, setError] = useState<string | null>(null);

    const save = useMutation({
        mutationFn: (ticketHeader: TicketHeaderSettings) => updateWeighingSettings({ ticketHeader }),
        onSuccess: (next) => {
            queryClient.setQueryData(weighingSettingsQueryKey, next);
            toast.success('Encabezado del tiquete guardado.');
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        const trimmed = Object.fromEntries(
            Object.entries(values).map(([key, value]) => [key, value.trim() ? value.trim() : null]),
        );
        const parsed = ticketHeaderSettingsSchema.safeParse(trimmed);
        if (!parsed.success) {
            setError(parsed.error.issues[0]?.message ?? 'Revisa los datos del encabezado.');
            return;
        }
        setError(null);
        save.mutate({
            legalName: parsed.data.legalName ?? null,
            taxId: parsed.data.taxId ?? null,
            facilityName: parsed.data.facilityName ?? null,
            address: parsed.data.address ?? null,
            phone: parsed.data.phone ?? null,
        });
    }

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {(error || save.error) && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {error ?? (save.error as ApiError).message ?? 'No se pudo guardar el encabezado.'}
                    </AlertDescription>
                </Alert>
            )}
            {FIELDS.map((field) => (
                <div key={field.key} className="grid gap-2">
                    <Label htmlFor={`ticket-header-${field.key}`}>{field.label}</Label>
                    <Input
                        id={`ticket-header-${field.key}`}
                        placeholder={field.key === 'legalName' ? organizationName : field.placeholder}
                        autoComplete="off"
                        maxLength={200}
                        value={values[field.key]}
                        onChange={(e) => setValues((current) => ({ ...current, [field.key]: e.target.value }))}
                    />
                </div>
            ))}
            <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="ghost" onClick={onDone}>
                    Cancelar
                </Button>
                <Button type="submit" disabled={save.isPending || !isOnline}>
                    {save.isPending ? 'Guardando…' : 'Guardar'}
                </Button>
            </div>
        </form>
    );
}
