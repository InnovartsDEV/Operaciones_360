import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { DisposalSite, CreateDisposalSite } from '@repo/shared';
import { AlertCircle, Clock, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { codeFromName } from '../../../../lib/code-from-name';
import { cn } from '../../../../lib/utils';
import { AddressLocationMap } from '../../../../components/AddressLocationMap';
import { useBusinessTerms } from '../../../../lib/business-terms';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Switch } from '../../../../components/ui/switch';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { disposalSitesQueryKey } from '../lib/disposal-sites';

export { disposalSitesQueryKey };

const WEEKDAYS = [
    { value: 1, short: 'Lun' },
    { value: 2, short: 'Mar' },
    { value: 3, short: 'Mié' },
    { value: 4, short: 'Jue' },
    { value: 5, short: 'Vie' },
    { value: 6, short: 'Sáb' },
    { value: 7, short: 'Dom' },
] as const;

export type ScheduleRange = { id: string; days: number[]; from: string; to: string };

let rangeSequence = 0;
function nextRangeId() {
    rangeSequence += 1;
    return `schedule-range-${rangeSequence}`;
}

function dayValue(label: string) {
    return WEEKDAYS.find((day) => day.short.toLowerCase() === label.trim().toLowerCase())?.value ?? null;
}

function parseDays(label: string): number[] | null {
    const trimmed = label.trim();
    if (trimmed === 'Todos los días') return [1, 2, 3, 4, 5, 6, 7];
    const result: number[] = [];
    for (const part of trimmed.split(',')) {
        const bounds = part.trim().split(/\s*[–-]\s*/);
        if (bounds.length === 2) {
            const start = dayValue(bounds[0]);
            const end = dayValue(bounds[1]);
            if (start === null || end === null || end < start) return null;
            for (let day = start; day <= end; day += 1) result.push(day);
        } else {
            const value = dayValue(part);
            if (value === null) return null;
            result.push(value);
        }
    }
    return result.length > 0 ? [...new Set(result)].sort((a, b) => a - b) : null;
}

export function formatDays(days: number[]) {
    const sorted = [...new Set(days)].sort((a, b) => a - b);
    if (sorted.length === 7) return 'Todos los días';
    const parts: string[] = [];
    let index = 0;
    while (index < sorted.length) {
        const start = sorted[index];
        let end = start;
        while (index + 1 < sorted.length && sorted[index + 1] === end + 1) {
            index += 1;
            end = sorted[index];
        }
        const startLabel = WEEKDAYS.find((day) => day.value === start)?.short ?? '';
        const endLabel = WEEKDAYS.find((day) => day.value === end)?.short ?? '';
        parts.push(start === end ? startLabel : `${startLabel}–${endLabel}`);
        index += 1;
    }
    return parts.join(', ');
}

export function parseSchedule(text: string): ScheduleRange[] {
    const trimmed = text.trim();
    if (!trimmed) return [];
    const ranges: ScheduleRange[] = [];
    for (const chunk of trimmed.split('·')) {
        const match = chunk
            .trim()
            .match(/^(.+?)\s+([0-2]\d:[0-5]\d)\s*[–-]\s*([0-2]\d:[0-5]\d)$/);
        if (!match) return [];
        const days = parseDays(match[1]);
        if (!days) return [];
        ranges.push({ id: nextRangeId(), days, from: match[2], to: match[3] });
    }
    return ranges;
}

function serializeSchedule(ranges: ScheduleRange[]) {
    return ranges.map((range) => `${formatDays(range.days)} ${range.from}–${range.to}`).join(' · ');
}

function SiteScheduleEditor({
    value,
    onChange,
}: {
    value: string;
    onChange: (next: string) => void;
}) {
    const [ranges, setRanges] = useState<ScheduleRange[]>(() => parseSchedule(value));
    const [days, setDays] = useState<number[]>([]);
    const [from, setFrom] = useState('08:00');
    const [to, setTo] = useState('17:00');
    const hasLegacy = ranges.length === 0 && value.trim() !== '';
    const invalidRange = !!from && !!to && to <= from;
    const canAdd = days.length > 0 && !!from && !!to && !invalidRange;

    function commit(next: ScheduleRange[]) {
        setRanges(next);
        onChange(next.length > 0 ? serializeSchedule(next) : '');
    }

    function toggleDay(day: number) {
        setDays((prev) =>
            prev.includes(day) ? prev.filter((item) => item !== day) : [...prev, day].sort((a, b) => a - b),
        );
    }

    function addPreset(preset: 'weekdays' | 'all' | 'full') {
        const nextDays =
            preset === 'weekdays' ? [1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6, 7];
        const nextFrom = preset === 'full' ? '00:00' : '08:00';
        const nextTo = preset === 'full' ? '23:59' : '17:00';
        const exists = ranges.some(
            (range) =>
                formatDays(range.days) === formatDays(nextDays) &&
                range.from === nextFrom &&
                range.to === nextTo,
        );
        if (exists) return;
        commit([...ranges, { id: nextRangeId(), days: nextDays, from: nextFrom, to: nextTo }]);
    }

    function addRange() {
        if (!canAdd) return;
        commit([...ranges, { id: nextRangeId(), days: [...days].sort((a, b) => a - b), from, to }]);
        setDays([]);
    }

    return (
        <section className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                    <Label>Horario de atención</Label>
                    <p className="text-xs text-muted-foreground">
                        Días y horas en que el lugar recibe vehículos. Se muestra en el portal del conductor.
                    </p>
                </div>
                <Clock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </div>

            {ranges.length > 0 && (
                <div className="flex flex-col gap-2">
                    {ranges.map((range) => (
                        <div
                            key={range.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm"
                        >
                            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                                <span className="font-medium text-foreground">{formatDays(range.days)}</span>
                                <span className="tabular-nums text-muted-foreground">
                                    {range.from} – {range.to}
                                </span>
                            </div>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Quitar horario ${formatDays(range.days)} ${range.from} a ${range.to}`}
                                onClick={() => commit(ranges.filter((item) => item.id !== range.id))}
                            >
                                <X />
                            </Button>
                        </div>
                    ))}
                </div>
            )}

            {hasLegacy && (
                <div className="flex items-start justify-between gap-2 rounded-lg border border-dashed border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                    <span>
                        Horario actual: <span className="font-medium text-foreground">{value}</span>. Agrega
                        tramos para reemplazarlo.
                    </span>
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 shrink-0 px-2 text-xs"
                        onClick={() => commit([])}
                    >
                        Quitar
                    </Button>
                </div>
            )}

            {ranges.length === 0 && !hasLegacy && (
                <p className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
                    Sin horario configurado.
                </p>
            )}

            <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-3">
                <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-muted-foreground">Días</span>
                    <div className="flex flex-wrap gap-1.5">
                        {WEEKDAYS.map((day) => {
                            const selected = days.includes(day.value);
                            return (
                                <button
                                    key={day.value}
                                    type="button"
                                    aria-pressed={selected}
                                    onClick={() => toggleDay(day.value)}
                                    className={cn(
                                        'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                        selected
                                            ? 'border-primary bg-primary text-primary-foreground'
                                            : 'border-border bg-background text-muted-foreground hover:bg-muted',
                                    )}
                                >
                                    {day.short}
                                </button>
                            );
                        })}
                    </div>
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
                    <div className="grid gap-1">
                        <Label htmlFor="site-schedule-from" className="text-xs">
                            Desde
                        </Label>
                        <Input
                            id="site-schedule-from"
                            type="time"
                            value={from}
                            onChange={(event) => setFrom(event.target.value)}
                        />
                    </div>
                    <span className="pb-2 text-xs text-muted-foreground">a</span>
                    <div className="grid gap-1">
                        <Label htmlFor="site-schedule-to" className="text-xs">
                            Hasta
                        </Label>
                        <Input
                            id="site-schedule-to"
                            type="time"
                            value={to}
                            onChange={(event) => setTo(event.target.value)}
                        />
                    </div>
                </div>
                {invalidRange && (
                    <p className="text-xs text-destructive">
                        La hora de fin debe ser mayor que la hora de inicio.
                    </p>
                )}
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!canAdd}
                    onClick={addRange}
                >
                    <Plus />
                    Agregar tramo
                </Button>
                <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-muted-foreground">Atajos</span>
                    <div className="grid grid-cols-3 gap-2">
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-auto flex-col items-start gap-0.5 px-2.5 py-2 text-left"
                            onClick={() => addPreset('weekdays')}
                        >
                            <span className="text-xs font-medium">Lun–Vie</span>
                            <span className="text-[10px] font-normal text-muted-foreground">
                                08:00–17:00
                            </span>
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-auto flex-col items-start gap-0.5 px-2.5 py-2 text-left"
                            onClick={() => addPreset('all')}
                        >
                            <span className="text-xs font-medium">Todos los días</span>
                            <span className="text-[10px] font-normal text-muted-foreground">
                                08:00–17:00
                            </span>
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-auto flex-col items-start gap-0.5 px-2.5 py-2 text-left"
                            onClick={() => addPreset('full')}
                        >
                            <span className="text-xs font-medium">24 horas</span>
                            <span className="text-[10px] font-normal text-muted-foreground">
                                00:00–23:59
                            </span>
                        </Button>
                    </div>
                </div>
            </div>
        </section>
    );
}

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
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-6">
            {save.error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(save.error as ApiError).message ?? `No se pudo guardar el ${terms.wasteEnabled ? 'sitio' : terms.site}.`}
                    </AlertDescription>
                </Alert>
            )}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 xl:items-start">
                <div className="grid gap-2">
                    <Label htmlFor="site-code">Código</Label>
                    <Input
                        id="site-code"
                        required
                        className="font-mono text-xs"
                        value={form.code}
                        onChange={(e) => setForm({ ...form, code: e.target.value })}
                    />
                </div>
                <div className="grid gap-2 sm:col-span-2 xl:col-span-2">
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
                <div className="grid gap-1.5">
                    <Label htmlFor="site-capacity">Capacidad</Label>
                    <Input
                        id="site-capacity"
                        type="number"
                        min={0}
                        placeholder="Sin límite"
                        value={form.capacity ?? ''}
                        onChange={(e) =>
                            setForm({
                                ...form,
                                capacity: e.target.value === '' ? null : Number(e.target.value),
                            })
                        }
                    />
                    <p className="text-xs text-muted-foreground">Déjalo vacío si no tiene límite.</p>
                </div>
            </div>
            <div className="grid flex-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-start">
                <div className="flex min-h-0 min-w-0 flex-col gap-2">
                    <div className="flex flex-col gap-0.5">
                        <Label htmlFor="site-address">Dirección y ubicación</Label>
                        <p className="text-xs text-muted-foreground">
                            Busca la dirección o haz clic directo sobre el mapa para fijar el punto.
                        </p>
                    </div>
                    <AddressLocationMap
                        inputId="site-address"
                        address={form.address ?? ''}
                        onAddressChange={(address) => setForm((prev) => ({ ...prev, address }))}
                        lat={form.lat ?? null}
                        lng={form.lng ?? null}
                        onLocationChange={(lat, lng) => setForm((prev) => ({ ...prev, lat, lng }))}
                        mapClassName="h-[420px] lg:h-[480px]"
                    />
                </div>
                <div className="flex min-w-0 flex-col gap-5">
                    <SiteScheduleEditor
                        value={form.schedule ?? ''}
                        onChange={(schedule) => setForm((prev) => ({ ...prev, schedule }))}
                    />
                    <div className="flex flex-col gap-3 border-t border-border pt-5">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Estado y operación
                        </p>
                        <div className="flex flex-col divide-y divide-border">
                            <div className="flex items-center justify-between gap-4 pb-3">
                                <div className="grid gap-0.5">
                                    <Label htmlFor="site-active" className="font-normal">
                                        Activo
                                    </Label>
                                    <p className="text-xs text-muted-foreground">
                                        Disponible para programar servicios.
                                    </p>
                                </div>
                                <Switch
                                    id="site-active"
                                    checked={form.active ?? true}
                                    onCheckedChange={(checked) =>
                                        setForm({ ...form, active: checked === true })
                                    }
                                />
                            </div>
                            <div className="flex items-start justify-between gap-4 pt-3">
                                <div className="grid gap-0.5">
                                    <Label htmlFor="site-requires-unload" className="font-normal">
                                        Exige confirmar la descarga
                                    </Label>
                                    <p
                                        id="site-requires-unload-hint"
                                        className="text-xs text-muted-foreground"
                                    >
                                        Si está activo, el conductor o la báscula deben confirmar la
                                        descarga en este lugar.
                                    </p>
                                </div>
                                <Switch
                                    id="site-requires-unload"
                                    checked={form.requiresUnloadConfirmation ?? true}
                                    onCheckedChange={(checked) =>
                                        setForm({ ...form, requiresUnloadConfirmation: checked === true })
                                    }
                                    aria-describedby="site-requires-unload-hint"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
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
