import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { DisposalSite, CreateDisposalSite } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { codeFromName } from '../../../../lib/code-from-name';
import { AddressLocationMap } from '../../../../components/AddressLocationMap';
import { useBusinessTerms } from '../../../../lib/business-terms';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { disposalSitesQueryKey } from '../lib/disposal-sites';

export { disposalSitesQueryKey };

const emptyForm: CreateDisposalSite = {
    code: '',
    name: '',
    address: '',
    schedule: '',
    capacity: null,
    lat: null,
    lng: null,
    active: true,
    requiresUnloadConfirmation: true,
};

export function DisposalSiteForm({ site, onDone }: { site?: DisposalSite; onDone: () => void }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const terms = useBusinessTerms();
    const [form, setForm] = useState<CreateDisposalSite>(
        site
            ? {
                  code: site.code,
                  name: site.name,
                  address: site.address ?? '',
                  schedule: site.schedule ?? '',
                  capacity: site.capacity,
                  lat: site.lat,
                  lng: site.lng,
                  active: site.active,
                  requiresUnloadConfirmation: site.requiresUnloadConfirmation,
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
            toast.success(`${terms.wasteEnabled ? 'Sitio' : 'Lugar'} ${site ? 'actualizado' : 'creado'}.`);
            await queryClient.invalidateQueries({ queryKey: disposalSitesQueryKey });
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate();
    }

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? `No se pudo guardar el ${terms.wasteEnabled ? 'sitio' : terms.site}.`}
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
                            onChange={(e) => {
                                const name = e.target.value;
                                setForm((prev) => ({ ...prev, name, code: codeFromName(name) }));
                            }}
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
                <div className="grid gap-2">
                    <Label htmlFor="site-address">Dirección</Label>
                    <AddressLocationMap
                        inputId="site-address"
                        address={form.address ?? ''}
                        onAddressChange={(address) => setForm((prev) => ({ ...prev, address }))}
                        lat={form.lat ?? null}
                        lng={form.lng ?? null}
                        onLocationChange={(lat, lng) => setForm((prev) => ({ ...prev, lat, lng }))}
                    />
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
                <div className="flex items-start gap-2">
                    <Checkbox
                        id="site-requires-unload"
                        className="mt-0.5"
                        checked={form.requiresUnloadConfirmation ?? true}
                        onCheckedChange={(checked) =>
                            setForm({ ...form, requiresUnloadConfirmation: checked === true })
                        }
                        aria-describedby="site-requires-unload-hint"
                    />
                    <div className="grid gap-1">
                        <Label htmlFor="site-requires-unload" className="font-normal">
                            Exige confirmar la descarga
                        </Label>
                        <p id="site-requires-unload-hint" className="text-xs text-muted-foreground">
                            Si está marcada, el conductor o la báscula deben confirmar la descarga en este lugar.
                        </p>
                    </div>
                </div>
            </div>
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
