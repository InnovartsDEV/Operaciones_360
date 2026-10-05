import * as React from 'react';
import { ClockIcon } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

function splitTime(value: string | null | undefined): [string | null, string | null] {
    const match = value?.match(/^(\d{2}):(\d{2})/);
    return match ? [match[1], match[2]] : [null, null];
}

function TimeColumn({
    label,
    options,
    selected,
    onSelect,
}: {
    label: string;
    options: string[];
    selected: string | null;
    onSelect: (option: string) => void;
}) {
    const listRef = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
        const list = listRef.current;
        const current = list?.querySelector<HTMLElement>('[aria-selected="true"]');
        if (list && current) {
            list.scrollTop = current.offsetTop - list.clientHeight / 2 + current.clientHeight / 2;
        }
    }, []);

    return (
        <div
            ref={listRef}
            role="listbox"
            aria-label={label}
            className="relative h-56 w-16 overflow-y-auto p-1"
        >
            {options.map((option) => (
                <button
                    key={option}
                    type="button"
                    role="option"
                    aria-selected={option === selected}
                    onClick={() => onSelect(option)}
                    className={cn(
                        'flex h-8 w-full items-center justify-center rounded-md text-sm tabular-nums transition-colors hover:bg-accent hover:text-accent-foreground',
                        option === selected && 'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground',
                    )}
                >
                    {option}
                </button>
            ))}
        </div>
    );
}

function TimePicker({
    id,
    value,
    onChange,
    placeholder = 'Selecciona una hora',
    disabled = false,
    size = 'default',
    className,
}: {
    id: string;
    value: string | null | undefined;
    onChange: (value: string) => void;
    placeholder?: string;
    disabled?: boolean;
    size?: 'default' | 'lg';
    className?: string;
}) {
    const [open, setOpen] = React.useState(false);
    const [hour, minute] = splitTime(value);

    return (
        <Popover modal open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    id={id}
                    type="button"
                    variant="outline"
                    disabled={disabled}
                    className={cn(
                        'w-full justify-start gap-2 px-3 text-left font-normal',
                        size === 'lg' && 'h-11 px-4 text-base',
                        !value && 'text-muted-foreground',
                        className,
                    )}
                >
                    <ClockIcon className={cn('shrink-0', size === 'lg' ? 'size-5' : 'size-4')} />
                    {value ? `${hour}:${minute}` : placeholder}
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-fit p-1" align="start">
                <div className="flex divide-x divide-border">
                    <TimeColumn
                        label="Hora"
                        options={HOURS}
                        selected={hour}
                        onSelect={(h) => onChange(`${h}:${minute ?? '00'}`)}
                    />
                    <TimeColumn
                        label="Minutos"
                        options={MINUTES}
                        selected={minute}
                        onSelect={(m) => {
                            onChange(`${hour ?? '08'}:${m}`);
                            setOpen(false);
                        }}
                    />
                </div>
            </PopoverContent>
        </Popover>
    );
}

export { TimePicker };
