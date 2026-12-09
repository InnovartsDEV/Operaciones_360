import { memo, useMemo, useState } from 'react';
import type { DriverWasteType } from '@repo/shared';
import { Check, ChevronsUpDown } from 'lucide-react';
import { cn } from '../../../../lib/utils';
import { Button } from '../../../../components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '../../../../components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '../../../../components/ui/popover';
import { WasteClassificationBadges } from '../../../../components/waste/waste-classification-badges';
import { businessTerms } from '../../../../lib/business-terms';

const MAX_VISIBLE = 40;

function normalize(text: string) {
    return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export const WasteTypeCombobox = memo(function WasteTypeCombobox({
    id,
    options,
    value,
    onChange,
    loading,
    invalid,
    wasteEnabled,
    placeholder,
}: {
    id?: string;
    options: DriverWasteType[];
    value: string;
    onChange: (id: string) => void;
    loading?: boolean;
    invalid?: boolean;
    wasteEnabled: boolean;
    placeholder?: string;
}) {
    const terms = businessTerms(wasteEnabled);
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');

    const indexed = useMemo(() => options.map((option) => ({ option, key: normalize(`${option.code ?? ''} ${option.name}`) })), [options]);
    const selected = useMemo(() => options.find((option) => option.id === value), [options, value]);
    const visible = useMemo(() => {
        const term = normalize(search.trim());
        const matches = term ? indexed.filter((entry) => entry.key.includes(term)) : indexed;
        return { items: matches.slice(0, MAX_VISIBLE).map((entry) => entry.option), total: matches.length };
    }, [indexed, search]);

    return (
        <Popover
            open={open}
            onOpenChange={(next) => {
                setOpen(next);
                if (!next) setSearch('');
            }}
        >
            <PopoverTrigger asChild>
                <Button
                    id={id}
                    type="button"
                    variant="outline"
                    role="combobox"
                    aria-expanded={open}
                    aria-label={terms.itemTypeTitle}
                    aria-invalid={invalid || undefined}
                    disabled={loading}
                    className="w-full min-w-0 justify-between font-normal"
                >
                    <span className={cn('truncate', !selected && 'text-muted-foreground')}>
                        {loading ? `Cargando ${terms.itemTypes}…` : (selected?.name ?? placeholder ?? terms.itemTypeTitle)}
                    </span>
                    <ChevronsUpDown className="opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
                <Command shouldFilter={false}>
                    <CommandInput placeholder={`Buscar ${terms.itemType}…`} value={search} onValueChange={setSearch} />
                    <CommandList>
                        <CommandEmpty>Sin resultados.</CommandEmpty>
                        <CommandGroup>
                            {visible.items.map((option) => (
                                <CommandItem
                                    key={option.id}
                                    value={option.id}
                                    onSelect={() => {
                                        onChange(option.id);
                                        setOpen(false);
                                        setSearch('');
                                    }}
                                >
                                    <Check className={cn('shrink-0', option.id === value ? 'opacity-100' : 'opacity-0')} />
                                    <span className="grid min-w-0 flex-1">
                                        <span className="truncate">{option.name}</span>
                                        {option.code && (
                                            <span className="truncate font-mono text-xs text-muted-foreground">
                                                {option.code}
                                            </span>
                                        )}
                                    </span>
                                    {(option.hazardous || option.ordinary) && (
                                        <WasteClassificationBadges
                                            hazardous={!!option.hazardous}
                                            ordinary={!!option.ordinary}
                                            className="shrink-0"
                                        />
                                    )}
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </CommandList>
                    {visible.total > MAX_VISIBLE && (
                        <p className="border-t px-3 py-2 text-xs text-muted-foreground">
                            Mostrando {MAX_VISIBLE} de {visible.total}. Escribe para buscar.
                        </p>
                    )}
                </Command>
            </PopoverContent>
        </Popover>
    );
});
