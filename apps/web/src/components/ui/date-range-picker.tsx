import * as React from 'react';
import { addDays, format, isSameDay, startOfWeek } from 'date-fns';
import { es } from 'date-fns/locale';
import { ArrowRight, CalendarIcon, X } from 'lucide-react';
import type { DateRange } from 'react-day-picker';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export type DateRangeValue = {
    from: string | null;
    to: string | null;
};

function parseDateValue(value: string | null | undefined): Date | undefined {
    if (!value) return undefined;
    const [y, m, d] = value.split('-').map(Number);
    if (!y || !m || !d) return undefined;
    return new Date(y, m - 1, d);
}

function toDateValue(date: Date | undefined): string | null {
    if (!date) return null;
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

const SHORTCUTS: { label: string; range: () => { from: Date; to: Date } }[] = [
    {
        label: 'Hoy',
        range: () => {
            const today = new Date();
            return { from: today, to: today };
        },
    },
    {
        label: 'Esta semana',
        range: () => {
            const start = startOfWeek(new Date(), { weekStartsOn: 1 });
            return { from: start, to: addDays(start, 6) };
        },
    },
    {
        label: 'Últimos 7 días',
        range: () => {
            const end = new Date();
            return { from: addDays(end, -6), to: end };
        },
    },
];

export function formatDateRangeLabel(range: DateRangeValue): string {
    const from = parseDateValue(range.from);
    if (!from) return '';
    const to = parseDateValue(range.to);
    if (!to || range.from === range.to) {
        return format(from, "d 'de' MMMM yyyy", { locale: es });
    }
    if (from.getFullYear() !== to.getFullYear()) {
        return `${format(from, "d 'de' MMMM yyyy", { locale: es })} – ${format(to, "d 'de' MMMM yyyy", { locale: es })}`;
    }
    if (from.getMonth() === to.getMonth()) {
        return `${format(from, 'd', { locale: es })} – ${format(to, "d 'de' MMMM yyyy", { locale: es })}`;
    }
    return `${format(from, "d 'de' MMMM", { locale: es })} – ${format(to, "d 'de' MMMM yyyy", { locale: es })}`;
}

function DateRangePicker({
    id,
    value,
    onChange,
    placeholder = 'Selecciona un rango de fechas',
    disabled = false,
    minDate,
    maxDate,
    size = 'default',
    className,
    'aria-describedby': ariaDescribedBy,
    'aria-invalid': ariaInvalid,
}: {
    id: string;
    value: DateRangeValue;
    onChange: (value: DateRangeValue) => void;
    placeholder?: string;
    disabled?: boolean;
    minDate?: string;
    maxDate?: string;
    size?: 'default' | 'lg';
    className?: string;
    'aria-describedby'?: string;
    'aria-invalid'?: boolean;
}) {
    const [open, setOpen] = React.useState(false);

    const selected: DateRange | undefined = React.useMemo(() => {
        const from = parseDateValue(value.from);
        if (!from) return undefined;
        return { from, to: parseDateValue(value.to) };
    }, [value.from, value.to]);

    const label = formatDateRangeLabel(value);
    const fromDate = parseDateValue(value.from);
    const toDate = parseDateValue(value.to);
    const compactLabel =
        fromDate && toDate && !isSameDay(fromDate, toDate)
            ? `${format(fromDate, 'd MMM yyyy', { locale: es })} → ${format(toDate, 'd MMM yyyy', { locale: es })}`
            : fromDate
              ? format(fromDate, 'd MMM yyyy', { locale: es })
              : '';
    const fromLabel = fromDate ? format(fromDate, 'd MMM yyyy', { locale: es }) : '—';
    const toLabel = toDate ? format(toDate, 'd MMM yyyy', { locale: es }) : '—';

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    id={id}
                    type="button"
                    variant="outline"
                    disabled={disabled}
                    aria-describedby={ariaDescribedBy}
                    aria-invalid={ariaInvalid}
                    title={label || placeholder}
                    className={cn(
                        'w-full min-w-0 justify-start gap-2 px-3 text-left font-normal',
                        size === 'lg' && 'h-11 px-4 text-base',
                        !label && 'text-muted-foreground',
                        className,
                    )}
                >
                    <CalendarIcon className={cn('shrink-0', size === 'lg' ? 'size-5' : 'size-4')} />
                    <span className="min-w-0 flex-1 truncate">{compactLabel || placeholder}</span>
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-fit p-0" align="start">
                <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-md bg-muted/50 px-2.5 py-1.5">
                        <span className="text-[11px] text-muted-foreground">Desde</span>
                        <span className="truncate text-sm font-medium">{fromLabel}</span>
                    </div>
                    <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-md bg-muted/50 px-2.5 py-1.5">
                        <span className="text-[11px] text-muted-foreground">Hasta</span>
                        <span className="truncate text-sm font-medium">{toLabel}</span>
                    </div>
                </div>
                <Calendar
                    mode="range"
                    numberOfMonths={2}
                    required
                    showOutsideDays={false}
                    selected={selected}
                    disabled={[
                        ...(minDate ? [{ before: parseDateValue(minDate)! }] : []),
                        ...(maxDate ? [{ after: parseDateValue(maxDate)! }] : []),
                    ]}
                    onSelect={(range) => {
                        if (!range?.from) {
                            onChange({ from: null, to: null });
                            return;
                        }
                        onChange({
                            from: toDateValue(range.from),
                            to: toDateValue(range.to ?? range.from),
                        });
                        if (range.to && !isSameDay(range.from, range.to)) setOpen(false);
                    }}
                    locale={es}
                    formatters={{
                        formatCaption: (date) => {
                            const label = format(date, 'LLLL yyyy', { locale: es });
                            return label.charAt(0).toUpperCase() + label.slice(1);
                        },
                    }}
                />
                <div className="flex flex-wrap items-center gap-1 border-t p-2">
                    {SHORTCUTS.map((shortcut) => (
                        <Button
                            key={shortcut.label}
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 text-xs"
                            onClick={() => {
                                const range = shortcut.range();
                                onChange({
                                    from: toDateValue(range.from),
                                    to: toDateValue(range.to),
                                });
                                setOpen(false);
                            }}
                        >
                            {shortcut.label}
                        </Button>
                    ))}
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="ml-auto h-8 text-xs text-muted-foreground"
                        onClick={() => {
                            const today = new Date();
                            onChange({
                                from: toDateValue(today),
                                to: toDateValue(today),
                            });
                            setOpen(false);
                        }}
                    >
                        <X />
                        Limpiar
                    </Button>
                </div>
            </PopoverContent>
        </Popover>
    );
}

export { DateRangePicker };
