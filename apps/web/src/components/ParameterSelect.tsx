import { useState } from 'react';
import type { Parameter } from '@repo/shared';
import { Check, ChevronsUpDown } from 'lucide-react';
import { cn } from '../lib/utils';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import { useParameterSearch, useParametersByIds } from '../lib/parameters-search';
import { Button } from './ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from './ui/command';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';

export function ParameterSelect({
    id,
    code,
    value,
    onChange,
    excludeIds,
    clearLabel,
    placeholder = 'Selecciona una opción',
    searchPlaceholder = 'Buscar…',
    invalid,
    disabled,
    className,
    'aria-label': ariaLabel,
    'aria-describedby': ariaDescribedBy,
}: {
    id?: string;
    code: string;
    value: string;
    onChange: (id: string, parameter: Parameter | null) => void;
    excludeIds?: readonly string[];
    clearLabel?: string;
    placeholder?: string;
    searchPlaceholder?: string;
    invalid?: boolean;
    disabled?: boolean;
    className?: string;
    'aria-label'?: string;
    'aria-describedby'?: string;
}) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search, 300);
    const results = useParameterSearch(code, { search: debouncedSearch, enabled: open });
    const selected = useParametersByIds([value]);
    const excluded = new Set(excludeIds ?? []);
    const options = results.items.filter((parameter) => !excluded.has(parameter.id));
    const showClear = !!clearLabel && !debouncedSearch.trim();
    const label = value ? (selected.nameOf(value) ?? (selected.isPending ? 'Cargando…' : value)) : null;

    return (
        <Popover
            modal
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
                    aria-label={ariaLabel}
                    aria-describedby={ariaDescribedBy}
                    aria-invalid={invalid || undefined}
                    disabled={disabled}
                    className={cn('w-full min-w-0 justify-between font-normal', className)}
                >
                    <span className={cn('truncate', !label && !clearLabel && 'text-muted-foreground')}>
                        {label ?? (clearLabel && !value ? clearLabel : placeholder)}
                    </span>
                    <ChevronsUpDown className="opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
                <Command shouldFilter={false}>
                    <CommandInput placeholder={searchPlaceholder} value={search} onValueChange={setSearch} />
                    <CommandList>
                        {!results.isPending && options.length === 0 && !showClear && (
                            <CommandEmpty>Sin resultados.</CommandEmpty>
                        )}
                        {results.isPending && <p className="px-3 py-2 text-sm text-muted-foreground">Buscando…</p>}
                        <CommandGroup>
                            {showClear && (
                                <CommandItem
                                    value="__clear__"
                                    onSelect={() => {
                                        onChange('', null);
                                        setOpen(false);
                                        setSearch('');
                                    }}
                                >
                                    <Check className={cn('shrink-0', !value ? 'opacity-100' : 'opacity-0')} />
                                    <span className="min-w-0 flex-1">{clearLabel}</span>
                                </CommandItem>
                            )}
                            {options.map((parameter) => (
                                <CommandItem
                                    key={parameter.id}
                                    value={parameter.id}
                                    onSelect={() => {
                                        onChange(parameter.id, parameter);
                                        setOpen(false);
                                        setSearch('');
                                    }}
                                >
                                    <Check className={cn('shrink-0', parameter.id === value ? 'opacity-100' : 'opacity-0')} />
                                    <span className="min-w-0 flex-1">{parameter.name}</span>
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </CommandList>
                    {results.hasNextPage && (
                        <div className="flex items-center justify-between gap-2 border-t px-3 py-2 text-xs text-muted-foreground">
                            <span>
                                Mostrando {results.items.length} de {results.total}. Escribe para buscar.
                            </span>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={results.isFetchingNextPage}
                                onClick={() => void results.fetchNextPage()}
                            >
                                {results.isFetchingNextPage ? 'Cargando…' : 'Cargar más'}
                            </Button>
                        </div>
                    )}
                </Command>
            </PopoverContent>
        </Popover>
    );
}
