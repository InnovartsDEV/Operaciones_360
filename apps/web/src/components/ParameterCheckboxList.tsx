import { useId, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useDebouncedValue } from '../hooks/use-debounced-value';
import { useParameterSearch, useParametersByIds } from '../lib/parameters-search';
import { Button } from './ui/button';
import { Checkbox } from './ui/checkbox';
import { Input } from './ui/input';
import { Label } from './ui/label';

export function ParameterCheckboxList({
    code,
    selected,
    onChange,
    searchPlaceholder = 'Buscar…',
    searchLabel = 'Buscar',
}: {
    code: string;
    selected: string[];
    onChange: (ids: string[]) => void;
    searchPlaceholder?: string;
    searchLabel?: string;
}) {
    const baseId = useId();
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search, 300);
    const results = useParameterSearch(code, { search: debouncedSearch });
    const selectedParameters = useParametersByIds(selected);
    const selectedSet = new Set(selected);

    function toggle(id: string, checked: boolean) {
        onChange(checked ? [...selected, id] : selected.filter((current) => current !== id));
    }

    return (
        <div className="flex flex-col gap-2">
            <div className="relative">
                <Search
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                />
                <Input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    aria-label={searchLabel}
                    placeholder={searchPlaceholder}
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={100}
                    className="pl-9"
                />
            </div>
            <p className="text-xs text-muted-foreground" aria-live="polite">
                {selected.length} seleccionados
                {results.total > 0 ? ` · ${results.total} ${debouncedSearch.trim() ? 'coinciden' : 'disponibles'}` : ''}
            </p>
            <div
                className="relative flex max-h-48 flex-col overflow-y-auto rounded-lg border border-border"
                role="group"
                aria-label={searchLabel}
            >
                {results.isPending && <p className="p-3 text-sm text-muted-foreground">Buscando…</p>}
                {!results.isPending && results.items.length === 0 && (
                    <p className="p-3 text-sm text-muted-foreground">Ningún elemento coincide con la búsqueda.</p>
                )}
                {results.items.map((parameter) => {
                    const inputId = `${baseId}-${parameter.id}`;
                    return (
                        <div
                            key={parameter.id}
                            className="flex items-center gap-3 border-b border-border px-3 py-2 last:border-b-0"
                        >
                            <Checkbox
                                id={inputId}
                                checked={selectedSet.has(parameter.id)}
                                onCheckedChange={(value) => toggle(parameter.id, value === true)}
                            />
                            <Label htmlFor={inputId} className="min-w-0 flex-1 font-normal break-words">
                                {parameter.name}
                            </Label>
                        </div>
                    );
                })}
                {results.hasNextPage && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={results.isFetchingNextPage}
                        onClick={() => void results.fetchNextPage()}
                    >
                        {results.isFetchingNextPage
                            ? 'Cargando…'
                            : `Mostrar más (${results.total - results.items.length} restantes)`}
                    </Button>
                )}
            </div>
            {selected.length > 0 && (
                <div className="flex flex-col gap-1">
                    <p className="text-xs font-medium text-foreground">Seleccionados</p>
                    <div className="relative flex max-h-28 flex-wrap gap-1 overflow-y-auto">
                        {selected.map((id) => (
                            <span
                                key={id}
                                className="inline-flex max-w-full items-center gap-1 rounded-md bg-secondary px-2 py-0.5 text-xs text-secondary-foreground"
                            >
                                <span className="truncate">{selectedParameters.nameOf(id) ?? '…'}</span>
                                <button
                                    type="button"
                                    className="shrink-0 rounded-sm text-muted-foreground hover:text-foreground"
                                    onClick={() => toggle(id, false)}
                                    aria-label={`Quitar ${selectedParameters.nameOf(id) ?? 'elemento'}`}
                                >
                                    <X className="size-3" />
                                </button>
                            </span>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
