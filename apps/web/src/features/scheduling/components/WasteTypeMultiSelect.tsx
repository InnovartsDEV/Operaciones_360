import { useState } from 'react';
import { ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export type WasteTypeOption = { id: string; name: string };

export function WasteTypeMultiSelect({
    id,
    options,
    value,
    onChange,
    disabled,
    loading,
    placeholder = 'Selecciona uno o varios tipos',
    describedBy,
}: {
    id?: string;
    options: WasteTypeOption[];
    value: string[];
    onChange: (ids: string[]) => void;
    disabled?: boolean;
    loading?: boolean;
    placeholder?: string;
    describedBy?: string;
}) {
    const [open, setOpen] = useState(false);
    const selected = options.filter((option) => value.includes(option.id));

    function toggle(optionId: string) {
        onChange(value.includes(optionId) ? value.filter((v) => v !== optionId) : [...value, optionId]);
    }

    return (
        <div className="grid min-w-0 gap-2">
            <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                    <Button
                        id={id}
                        type="button"
                        variant="outline"
                        role="combobox"
                        aria-expanded={open}
                        aria-describedby={describedBy}
                        disabled={disabled || loading}
                        className="w-full min-w-0 justify-between font-normal"
                    >
                        <span className={cn('truncate', selected.length === 0 && 'text-muted-foreground')}>
                            {loading
                                ? 'Cargando tipos de residuo…'
                                : selected.length > 0
                                  ? `${selected.length} seleccionado${selected.length === 1 ? '' : 's'}`
                                  : placeholder}
                        </span>
                        <ChevronsUpDown className="opacity-50" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
                    <Command>
                        <CommandInput placeholder="Buscar tipo de residuo…" />
                        <CommandList>
                            <CommandEmpty>Sin resultados.</CommandEmpty>
                            <CommandGroup>
                                {options.map((option) => (
                                    <CommandItem
                                        key={option.id}
                                        value={option.name}
                                        data-checked={value.includes(option.id)}
                                        onSelect={() => toggle(option.id)}
                                    >
                                        <span className="min-w-0 flex-1">{option.name}</span>
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        </CommandList>
                    </Command>
                </PopoverContent>
            </Popover>
            {selected.length > 0 && (
                <ul className="flex flex-wrap gap-1.5" aria-label="Tipos de residuo seleccionados">
                    {selected.map((option) => (
                        <li key={option.id} className="min-w-0 max-w-full">
                            <Badge variant="secondary" className="max-w-full">
                                <span className="truncate">{option.name}</span>
                            </Badge>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
