import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { DisposalSite, CreateDisposalSite } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Checkbox } from '../ui/checkbox';
import { Alert, AlertDescription } from '../ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';

export const disposalSitesQueryKey = ['disposal-sites'] as const;

const emptyForm: CreateDisposalSite = {
    code: '',
    name: '',
    address: '',
    schedule: '',
    capacity: null,
    active: true,
};

export function DisposalSiteForm({ site, onDone }: { site?: DisposalSite; onDone: () => void }) {
    const queryClient = useQueryClient();
    const [form, setForm] = useState<CreateDisposalSite>(
        site
            ? {
                  code: site.code,
                  name: site.name,
                  address: site.address ?? '',
                  schedule: site.schedule ?? '',
                  capacity: site.capacity,
                  active: site.active,
              }
            : emptyForm,
    );

    const save = useMutation({
        mutationFn: async () => {
            if (site) {
                return apiClient.patch<DisposalSite>(`/api/disposal-sites/${site.id}`, form);
            }
            return apiClient.post<DisposalSite>('/api/disposal-sites', form);
        },
        onSuccess: async () => {
            toast.success(site ? 'Sitio actualizado.' : 'Sitio creado.');
            await queryClient.invalidateQueries({ queryKey: disposalSitesQueryKey });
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
                <DialogTitle>{site ? 'Editar sitio' : 'Crear sitio'}</DialogTitle>
                <DialogDescription>
                    {site
                        ? 'Modifica los datos del sitio de disposición.'
                        : 'Completa los datos para crear un sitio de disposición final.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-4">
                    {save.error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(save.error as ApiError).message ?? 'No se pudo guardar el sitio.'}
                            </AlertDescription>
                        </Alert>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="site-code">Código</Label>
                            <Input
                                id="site-code"
                                required
                                value={form.code}
                                onChange={(e) => setForm({ ...form, code: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="site-name">Nombre</Label>
                            <Input
                                id="site-name"
                                required
                                value={form.name}
                                onChange={(e) => setForm({ ...form, name: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                            <Label htmlFor="site-address">Dirección</Label>
                            <Input
                                id="site-address"
                                value={form.address ?? ''}
                                onChange={(e) => setForm({ ...form, address: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="site-schedule">Horario</Label>
                            <Input
                                id="site-schedule"
                                value={form.schedule ?? ''}
                                onChange={(e) => setForm({ ...form, schedule: e.target.value })}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="site-capacity">Capacidad</Label>
                            <Input
                                id="site-capacity"
                                type="number"
                                min={0}
                                value={form.capacity ?? ''}
                                onChange={(e) =>
                                    setForm({
                                        ...form,
                                        capacity: e.target.value === '' ? null : Number(e.target.value),
                                    })
                                }
                            />
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Checkbox
                            id="site-active"
                            checked={form.active ?? true}
                            onCheckedChange={(checked) => setForm({ ...form, active: checked === true })}
                        />
                        <Label htmlFor="site-active" className="font-normal">
                            Activo
                        </Label>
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
