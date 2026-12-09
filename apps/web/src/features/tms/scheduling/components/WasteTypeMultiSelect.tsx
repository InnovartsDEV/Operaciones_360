import { useMemo, useState } from 'react';
import { ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { WasteClassificationBadges } from '@/components/waste/waste-classification-badges';
import { WasteTypeOverflowBadge } from './WasteTypeChips';
import { useBusinessTerms } from '../../../../lib/business-terms';

const PAGE_SIZE = 50;

function normalize(text: string) {
    return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

export type WasteTypeOption = {
    id: string;
    name: string;
    code?: string;
    hazardous?: boolean;
    ordinary?: boolean;
};

export type WasteTypeRemoteSource = {
    search: string;
    onSearchChange: (search: string) => void;
    total: number;
    hasMore: boolean;
    onLoadMore: () => void;
    loadingMore: boolean;
    fetching: boolean;
    onOpenChange?: (open: boolean) => void;
    selectedOptions: WasteTypeOption[];
};

export function WasteTypeMultiSelect({
    id,
    options,
    value,
    onChange,
    disabled,
    loading,
    placeholder = 'Selecciona uno o varios tipos',
    describedBy,
    maxVisibleChips,
    remote,
}: {
    id?: string;
    options: WasteTypeOption[];
    value: string[];
    onChange: (ids: string[]) => void;
    disabled?: boolean;
    loading?: boolean;
    placeholder?: string;
    describedBy?: string;
    maxVisibleChips?: number;
    remote?: WasteTypeRemoteSource;
}) {
    const terms = useBusinessTerms();
    const [open, setOpen] = useState(false);
    const [localSearch, setLocalSearch] = useState('');
    const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
    const search = remote ? remote.search : localSearch;
    const selected = remote
        ? remote.selectedOptions
        : options.filter((option) => value.includes(option.id));
    const filtered = useMemo(() => {
        if (remote) return options;
        const term = normalize(localSearch.trim());
        if (!term) return options;
        return options.filter((option) => normalize(`${option.code ?? ''} ${option.name}`).includes(term));
    }, [options, localSearch, remote]);
    const visible = remote ? options : filtered.slice(0, visibleCount);
    const total = remote ? remote.total : filtered.length;
    const remaining = remote ? (remote.hasMore ? total - visible.length : 0) : filtered.length - visible.length;
    const selectedCount = remote ? value.length : selected.length;

    function changeSearch(next: string) {
        if (remote) {
            remote.onSearchChange(next);
            return;
        }
        setLocalSearch(next);
        setVisibleCount(PAGE_SIZE);
    }

    function loadMore() {
        if (remote) {
            remote.onLoadMore();
            return;
        }
        setVisibleCount((count) => count + PAGE_SIZE);
    }

    function toggle(optionId: string) {
        onChange(value.includes(optionId) ? value.filter((v) => v !== optionId) : [...value, optionId]);
    }

    return (
        <div className="grid min-w-0 gap-2">
            <Popover
                open={open}
                onOpenChange={(next) => {
                    setOpen(next);
                    remote?.onOpenChange?.(next);
                    if (!next) changeSearch('');
                }}
            >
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
                        <span className={cn('truncate', selectedCount === 0 && 'text-muted-foreground')}>
                            {loading
                                ? `Cargando tipos de ${terms.item}…`
                                : selectedCount > 0
                                  ? `${selectedCount} seleccionado${selectedCount === 1 ? '' : 's'}`
                                  : placeholder}
                        </span>
                        <ChevronsUpDown className="opacity-50" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
                    <Command shouldFilter={false}>
                        <CommandInput
                            placeholder={`Buscar tipo de ${terms.item}…`}
                            value={search}
                            onValueChange={changeSearch}
                        />
                        <CommandList>
                            <CommandEmpty>
                                {remote?.fetching ? `Cargando tipos de ${terms.item}…` : 'Sin resultados.'}
                            </CommandEmpty>
                            <CommandGroup>
                                {visible.map((option) => (
                                    <CommandItem
                                        key={option.id}
                                        value={`${option.code ?? ''} ${option.name}`}
                                        data-checked={value.includes(option.id)}
                                        onSelect={() => toggle(option.id)}
                                    >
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
                            {remaining > 0 && (
                                <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs text-muted-foreground">
                                    <span>
                                        Mostrando {visible.length} de {total}
                                    </span>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        disabled={remote?.loadingMore}
                                        onClick={loadMore}
                                    >
                                        {remote?.loadingMore
                                            ? 'Cargando…'
                                            : `Mostrar ${Math.min(PAGE_SIZE, remaining)} más`}
                                    </Button>
                                </div>
                            )}
                        </CommandList>
                    </Command>
                </PopoverContent>
            </Popover>
            {selected.length > 0 && (
                <ul className="flex flex-wrap gap-1.5" aria-label={`Tipos de ${terms.item} seleccionados`}>
                    {(maxVisibleChips === undefined ? selected : selected.slice(0, maxVisibleChips)).map((option) => (
                        <li key={option.id} className="min-w-0 max-w-full">
                            <Badge variant="secondary" className="max-w-full">
                                <span className="truncate">{option.name}</span>
                            </Badge>
                        </li>
                    ))}
                    {maxVisibleChips !== undefined && selected.length > maxVisibleChips && (
                        <li>
                            <WasteTypeOverflowBadge hidden={selected.slice(maxVisibleChips)} />
                        </li>
                    )}
                </ul>
            )}
        </div>
    );
}
