import { documentNumberInputMode, sanitizeDocumentNumber } from '@/lib/input-masks';
import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    createClientDriverSchema,
    type ClientFleetDriver,
    type DriverDocumentType,
} from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '@/lib/api-client';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useOnlineStatus } from '../../hooks/use-online-status';
import { CLIENT_DRIVER_DOCUMENT_TYPES, clientFleetKeys } from './client-fleet-api';
import { OnlineButton } from '@/components/OnlineButton';

const documentNumberMaxLength: Record<DriverDocumentType, number> = {
    CC: 10,
    CE: 7,
    TI: 11,
    PASAPORTE: 9,
};

export function ClientDriverForm({
    basePath,
    driver,
    onDone,
}: {
    basePath: string;
    driver?: ClientFleetDriver;
    onDone: (driver?: ClientFleetDriver) => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [name, setName] = useState(driver?.name ?? '');
    const [phone, setPhone] = useState(driver?.phone ?? '');
    const [typeDocument, setTypeDocument] = useState<DriverDocumentType | ''>(
        (driver?.typeDocument as DriverDocumentType | undefined) ?? '',
    );
    const [numberDocument, setNumberDocument] = useState(driver?.numberDocument ?? '');
    const [submitted, setSubmitted] = useState(false);

    const payload = useMemo(
        () => ({ name, phone: phone.trim() || null, typeDocument, numberDocument }),
        [name, phone, typeDocument, numberDocument],
    );
    const parseResult = useMemo(() => createClientDriverSchema.safeParse(payload), [payload]);
    const fieldErrors = useMemo(() => {
        if (parseResult.success) return {} as Record<string, string>;
        const errors: Record<string, string> = {};
        for (const issue of parseResult.error.issues) {
            const key = String(issue.path[0] ?? '');
            if (key && !errors[key]) errors[key] = issue.message;
        }
        return errors;
    }, [parseResult]);
    const showError = (field: string) => (submitted ? fieldErrors[field] : undefined);

    const save = useMutation({
        mutationFn: async () => {
            if (driver) {
                return apiClient.patch<ClientFleetDriver>(`${basePath}/drivers/${driver.id}`, payload);
            }
            return apiClient.post<ClientFleetDriver>(`${basePath}/drivers`, payload);
        },
        onSuccess: async (saved) => {
            toast.success(driver ? 'Conductor actualizado.' : 'Conductor creado.');
            await queryClient.invalidateQueries({ queryKey: clientFleetKeys.drivers(basePath) });
            onDone(saved);
        },
    });

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        setSubmitted(true);
        if (!parseResult.success) {
            toast.error('Existen campos requeridos sin diligenciar o inválidos.');
            return;
        }
        save.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>{driver ? 'Editar conductor' : 'Agregar conductor'}</DialogTitle>
                <DialogDescription>
                    {driver
                        ? 'Modifica los datos del conductor.'
                        : 'Registra un conductor de tu flota para tus entregas en planta.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo guardar el conductor.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-2 sm:col-span-2">
                        <Label htmlFor="client-driver-name">
                            Nombre<span className="text-destructive"> *</span>
                        </Label>
                        <Input
                            id="client-driver-name"
                            value={name}
                            aria-invalid={!!showError('name')}
                            onChange={(event) => setName(event.target.value)}
                        />
                        {showError('name') && <p className="text-xs text-destructive">{fieldErrors.name}</p>}
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="client-driver-type-document">
                            Tipo de documento<span className="text-destructive"> *</span>
                        </Label>
                        <Select
                            value={typeDocument || undefined}
                            onValueChange={(value) => setTypeDocument(value as DriverDocumentType)}
                        >
                            <SelectTrigger
                                id="client-driver-type-document"
                                className="w-full"
                                aria-invalid={!!showError('typeDocument')}
                            >
                                <SelectValue placeholder="Selecciona un tipo" />
                            </SelectTrigger>
                            <SelectContent>
                                {CLIENT_DRIVER_DOCUMENT_TYPES.map((option) => (
                                    <SelectItem key={option.value} value={option.value}>
                                        {option.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        {showError('typeDocument') && (
                            <p className="text-xs text-destructive">{fieldErrors.typeDocument}</p>
                        )}
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="client-driver-number-document">
                            Número de identificación<span className="text-destructive"> *</span>
                        </Label>
                        <Input
                            id="client-driver-number-document"
                            value={numberDocument}
                            aria-invalid={!!showError('numberDocument')}
                            maxLength={typeDocument ? documentNumberMaxLength[typeDocument] : undefined}
                            inputMode={documentNumberInputMode(typeDocument)}
                            onChange={(event) => setNumberDocument(sanitizeDocumentNumber(typeDocument, event.target.value))}
                        />
                        {showError('numberDocument') && (
                            <p className="text-xs text-destructive">{fieldErrors.numberDocument}</p>
                        )}
                    </div>
                    <div className="grid gap-2 sm:col-span-2">
                        <Label htmlFor="client-driver-phone">Teléfono</Label>
                        <Input
                            id="client-driver-phone"
                            type="tel"
                            value={phone}
                            onChange={(event) => setPhone(event.target.value)}
                        />
                    </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={() => onDone()}>
                        Cancelar
                    </Button>
                    <OnlineButton type="submit" disabled={save.isPending || !isOnline}>
                        {save.isPending ? 'Guardando…' : 'Guardar'}
                    </OnlineButton>
                </div>
            </form>
        </>
    );
}
