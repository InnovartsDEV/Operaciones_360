import { useState } from 'react';
import { isHazardousWasteType, isOrdinaryWasteType, type WasteType } from '@repo/shared';
import { Check, ChevronsUpDown } from 'lucide-react';
import { cn } from '../../../../lib/utils';
import { useDebouncedValue } from '../../../../hooks/use-debounced-value';
import { useWasteTypeSearch, useWasteTypesByIds } from '../lib/waste-types';
import { Button } from '../../../../components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '../../../../components/ui/command';
import { WasteClassificationBadges } from '../../../../components/waste/waste-classification-badges';
import { Popover, PopoverContent, PopoverTrigger } from '../../../../components/ui/popover';

export function WasteTypeSelect({
    id,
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
    portalOrganizationId,
    showClassification = true,
    fallbackLabel,
}: {
    id?: string;
    value: string;
    onChange: (id: string, wasteType: WasteType | null) => void;
    excludeIds?: readonly string[];
    clearLabel?: string;
    placeholder?: string;
    searchPlaceholder?: string;
    invalid?: boolean;
    disabled?: boolean;
    className?: string;
    'aria-label'?: string;
    'aria-describedby'?: string;
    portalOrganizationId?: string;
    showClassification?: boolean;
    fallbackLabel?: string | null;
}) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search, 300);
    const results = useWasteTypeSearch({ search: debouncedSearch, enabled: open, portalOrganizationId });
    const selected = useWasteTypesByIds([value], portalOrganizationId);
    const excluded = new Set(excludeIds ?? []);
    const options = results.items.filter((wasteType) => !excluded.has(wasteType.id));
    const showClear = !!clearLabel && !debouncedSearch.trim();
    const label = value
        ? (selected.nameOf(value) ??
          fallbackLabel ??
          (selected.isPending ? 'Cargando…' : 'Tipo de residuo no disponible'))
        : null;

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
            <PopoverContent
                className="w-[min(36rem,calc(100vw-2rem))] min-w-(--radix-popover-trigger-width) p-0"
                align="start"
            >
                <Command shouldFilter={false}>
                    <CommandInput placeholder={searchPlaceholder} value={search} onValueChange={setSearch} />
                    <CommandList className="max-h-[min(26rem,50vh)]">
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
                            {options.map((wasteType) => (
                                <CommandItem
                                    key={wasteType.id}
                                    value={wasteType.id}
                                    onSelect={() => {
                                        onChange(wasteType.id, wasteType);
                                        setOpen(false);
                                        setSearch('');
                                    }}
                                >
                                    <Check className={cn('shrink-0', wasteType.id === value ? 'opacity-100' : 'opacity-0')} />
                                    <span className="grid min-w-0 flex-1">
                                        <span className="truncate">{wasteType.name}</span>
                                        <span className="truncate font-mono text-xs text-muted-foreground">
                                            {wasteType.code}
                                        </span>
                                    </span>
                                    {showClassification && (isHazardousWasteType(wasteType) || isOrdinaryWasteType(wasteType)) && (
                                        <WasteClassificationBadges
                                            hazardous={isHazardousWasteType(wasteType)}
                                            ordinary={isOrdinaryWasteType(wasteType)}
                                            className="shrink-0"
                                        />
                                    )}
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
