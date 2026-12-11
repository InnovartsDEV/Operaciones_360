import { documentNumberInputMode, sanitizeDocumentNumber } from '@/lib/input-masks';
import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    createDriverSchema,
    type CreateDriver,
    type Driver,
    type DriverDocumentType,
    type TransportationCompany,
} from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { schedulingKeys } from '../api/query-keys';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

const documentTypeOptions: { value: DriverDocumentType; label: string }[] = [
    { value: 'CC', label: 'Cédula de ciudadanía' },
    { value: 'CE', label: 'Cédula de extranjería' },
    { value: 'TI', label: 'Tarjeta de identidad' },
    { value: 'PASAPORTE', label: 'Pasaporte' },
];

// Matches the max length each pattern in driverDocumentNumberPatterns (driver.ts) allows,
// so the field can't be typed past what the format actually accepts.
const documentNumberMaxLength: Record<DriverDocumentType, number> = {
    CC: 10,
    CE: 7,
    TI: 11,
    PASAPORTE: 9,
};

type DriverFormState = {
    name: string;
    email: string;
    phone: string;
    typeDocument: DriverDocumentType | '';
    numberDocument: string;
    companyId: string | null;
};

const emptyForm: DriverFormState = {
    name: '',
    email: '',
    phone: '',
    typeDocument: '',
    numberDocument: '',
    companyId: null,
};

export function DriverForm({
    driver,
    companies,
    onDone,
}: {
    driver?: Driver;
    companies?: TransportationCompany[];
    onDone: (driver?: Driver) => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<DriverFormState>(
        driver
            ? {
                  name: driver.name,
                  email: driver.email ?? '',
                  phone: driver.phone ?? '',
                  typeDocument: driver.typeDocument as DriverDocumentType,
                  numberDocument: driver.numberDocument,
                  companyId: driver.companyId,
              }
            : emptyForm,
    );
    const [submitted, setSubmitted] = useState(false);

    const parseResult = useMemo(() => createDriverSchema.safeParse(form), [form]);

    const fieldErrors = useMemo(() => {
        if (parseResult.success) return {};
        const errors: Record<string, string> = {};
        for (const issue of parseResult.error.issues) {
            const key = String(issue.path[0] ?? '');
            if (key && !errors[key]) errors[key] = issue.message;
        }
        return errors;
    }, [parseResult]);

    const showError = (field: string) => submitted && fieldErrors[field];

    const save = useMutation({
        mutationFn: async (payload: CreateDriver) => {
            if (driver) {
                return apiClient.patch<Driver>(`/api/drivers/${driver.id}`, payload);
            }
            return apiClient.post<Driver>('/api/drivers', payload);
        },
        onSuccess: async (savedDriver) => {
            toast.success(driver ? 'Conductor actualizado.' : 'Conductor creado.');
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.drivers() });
            onDone(savedDriver);
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setSubmitted(true);

        if (!parseResult.success) {
            toast.error('Existen campos requeridos sin diligenciar o inválidos.');
            return;
        }

        save.mutate(parseResult.data);
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>{driver ? 'Editar conductor' : 'Crear conductor'}</DialogTitle>
                <DialogDescription>
                    {driver ? 'Modifica los datos del conductor.' : 'Completa los datos para registrar un conductor.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-4">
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
                            <Label htmlFor="driver-name">Nombre</Label>
                            <Input
                                id="driver-name"
                                required
                                value={form.name}
                                onChange={(e) => setForm({ ...form, name: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="driver-email">Correo</Label>
                            <Input
                                id="driver-email"
                                type="email"
                                required
                                value={form.email}
                                onChange={(e) => setForm({ ...form, email: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="driver-phone">Teléfono</Label>
                            <Input
                                id="driver-phone"
                                value={form.phone ?? ''}
                                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="driver-type-document">Tipo de documento</Label>
                            <Select
                                value={form.typeDocument || undefined}
                                onValueChange={(value) =>
                                    setForm({ ...form, typeDocument: value as DriverDocumentType })
                                }
                            >
                                <SelectTrigger
                                    id="driver-type-document"
                                    className="w-full"
                                    aria-invalid={!!showError('typeDocument')}
                                >
                                    <SelectValue placeholder="Selecciona un tipo" />
                                </SelectTrigger>
                                <SelectContent>
                                    {documentTypeOptions.map((option) => (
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
                            <Label htmlFor="driver-number-document">Número de identificación</Label>
                            <Input
                                id="driver-number-document"
                                required
                                aria-invalid={!!showError('numberDocument')}
                                maxLength={form.typeDocument ? documentNumberMaxLength[form.typeDocument] : undefined}
                                value={form.numberDocument}
                                inputMode={documentNumberInputMode(form.typeDocument)}
                                onChange={(e) =>
                                    setForm({ ...form, numberDocument: sanitizeDocumentNumber(form.typeDocument, e.target.value) })
                                }
                            />
                            {showError('numberDocument') && (
                                <p className="text-xs text-destructive">{fieldErrors.numberDocument}</p>
                            )}
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="driver-company">Empresa de transporte</Label>
                            <Select
                                value={form.companyId ?? '__none__'}
                                onValueChange={(value) =>
                                    setForm({ ...form, companyId: value === '__none__' ? null : value })
                                }
                            >
                                <SelectTrigger id="driver-company" className="w-full">
                                    <SelectValue placeholder="Sin empresa asociada" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="__none__">Sin empresa asociada</SelectItem>
                                    {companies?.map((company) => (
                                        <SelectItem key={company.id} value={company.id}>
                                            {company.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={() => onDone()}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending || !isOnline}>
                        {save.isPending ? 'Guardando…' : 'Guardar'}
                    </Button>
                </div>
            </form>
        </>
    );
}
