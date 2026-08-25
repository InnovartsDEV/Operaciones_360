import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateTransportationCompany, TransportationCompany } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { schedulingKeys } from '../api/query-keys';

const emptyForm: CreateTransportationCompany = {
    name: '',
    email: '',
    phone: '',
    typeDocument: '',
    numberDocument: '',
    country: '',
    deparment: '',
    city: '',
    address: '',
};

export function TransportationCompanyForm({
    company,
    onDone,
}: {
    company?: TransportationCompany;
    onDone: () => void;
}) {
    const queryClient = useQueryClient();
    const [form, setForm] = useState<CreateTransportationCompany>(
        company
            ? {
                  name: company.name,
                  email: company.email,
                  phone: company.phone ?? '',
                  typeDocument: company.typeDocument,
                  numberDocument: company.numberDocument,
                  country: company.country,
                  deparment: company.deparment,
                  city: company.city,
                  address: company.address,
              }
            : emptyForm,
    );

    const save = useMutation({
        mutationFn: async () => {
            if (company) {
                return apiClient.patch<TransportationCompany>(
                    `/api/transportation-companies/${company.id}`,
                    form,
                );
            }
            return apiClient.post<TransportationCompany>('/api/transportation-companies', form);
        },
        onSuccess: async () => {
            toast.success(company ? 'Empresa de transporte actualizada.' : 'Empresa de transporte creada.');
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.transportationCompanies() });
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>{company ? 'Editar empresa de transporte' : 'Crear empresa de transporte'}</DialogTitle>
                <DialogDescription>
                    {company
                        ? 'Modifica los datos de la empresa de transporte.'
                        : 'Completa los datos para registrar una empresa de transporte.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-4">
                    {save.error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(save.error as ApiError).message ?? 'No se pudo guardar la empresa de transporte.'}
                            </AlertDescription>
                        </Alert>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="company-name">Nombre</Label>
                            <Input
                                id="company-name"
                                required
                                value={form.name}
                                onChange={(e) => setForm({ ...form, name: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="company-email">Correo</Label>
                            <Input
                                id="company-email"
                                type="email"
                                required
                                value={form.email}
                                onChange={(e) => setForm({ ...form, email: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="company-phone">Teléfono</Label>
                            <Input
                                id="company-phone"
                                value={form.phone ?? ''}
                                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="company-type-document">Tipo de documento</Label>
                            <Input
                                id="company-type-document"
                                required
                                value={form.typeDocument}
                                onChange={(e) => setForm({ ...form, typeDocument: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="company-number-document">Número de documento</Label>
                            <Input
                                id="company-number-document"
                                required
                                value={form.numberDocument}
                                onChange={(e) => setForm({ ...form, numberDocument: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="company-country">País</Label>
                            <Input
                                id="company-country"
                                required
                                value={form.country}
                                onChange={(e) => setForm({ ...form, country: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="company-department">Departamento</Label>
                            <Input
                                id="company-department"
                                required
                                value={form.deparment}
                                onChange={(e) => setForm({ ...form, deparment: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="company-city">Ciudad</Label>
                            <Input
                                id="company-city"
                                required
                                value={form.city}
                                onChange={(e) => setForm({ ...form, city: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="company-address">Dirección</Label>
                            <Input
                                id="company-address"
                                required
                                value={form.address}
                                onChange={(e) => setForm({ ...form, address: e.target.value })}
                            />
                        </div>
                    </div>
                </div>
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending}>
                        {save.isPending ? 'Guardando…' : 'Guardar'}
                    </Button>
                </div>
            </form>
        </>
    );
}
