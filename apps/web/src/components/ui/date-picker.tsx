import * as React from 'react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { CalendarIcon } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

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

function DatePicker({
    id,
    value,
    onChange,
    placeholder = 'Selecciona una fecha',
    disabled = false,
    minDate,
    size = 'default',
    className,
    'aria-describedby': ariaDescribedBy,
    'aria-invalid': ariaInvalid,
}: {
    id: string;
    value: string | null | undefined;
    onChange: (value: string | null) => void;
    placeholder?: string;
    disabled?: boolean;
    minDate?: string;
    size?: 'default' | 'lg';
    className?: string;
    'aria-describedby'?: string;
    'aria-invalid'?: boolean;
}) {
    const [open, setOpen] = React.useState(false);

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
                    className={cn(
                        'w-full justify-start gap-2 px-3 text-left font-normal',
                        size === 'lg' && 'h-11 px-4 text-base',
                        !value && 'text-muted-foreground',
                        className,
                    )}
                >
                    <CalendarIcon className={cn('shrink-0', size === 'lg' ? 'size-5' : 'size-4')} />
                    {value ? format(parseDateValue(value)!, 'PPP', { locale: es }) : placeholder}
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-fit p-0" align="start">
                <Calendar
                    mode="single"
                    selected={parseDateValue(value)}
                    disabled={minDate ? { before: parseDateValue(minDate)! } : undefined}
                    onSelect={(date) => {
                        onChange(toDateValue(date));
                        setOpen(false);
                    }}
                    locale={es}
                    formatters={{
                        formatCaption: (date) => {
                            const label = format(date, 'LLLL yyyy', { locale: es });
                            return label.charAt(0).toUpperCase() + label.slice(1);
                        },
                    }}
                />
            </PopoverContent>
        </Popover>
    );
}

export { DatePicker };