import { ListFilterPlus } from 'lucide-react';
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { cn } from '@/lib/utils';

export type MultiFilterOption = {
    value: string;
    label: string;
    count?: number;
};

type ColumnMultiFilterHeaderProps = {
    label: string;
    options: MultiFilterOption[];
    selected: string[];
    onChange: (values: string[]) => void;
};

export function ColumnMultiFilterHeader({
    label,
    options,
    selected,
    onChange,
}: ColumnMultiFilterHeaderProps) {
    const hasActiveFilter = selected.length > 0;

    function toggle(value: string) {
        if (selected.includes(value)) {
            onChange(selected.filter((item) => item !== value));
            return;
        }
        onChange([...selected, value]);
    }

    return (
        <div className="flex items-center gap-1">
            <span>{label}</span>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button
                        type="button"
                        className={cn(
                            'rounded-md p-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground',
                            hasActiveFilter && 'text-primary',
                        )}
                        aria-label={`Filtrar por ${label}`}
                    >
                        <ListFilterPlus className="size-3.5" />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-56">
                    <DropdownMenuLabel>Filtrar por {label.toLowerCase()}</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {options.map((option) => (
                        <DropdownMenuCheckboxItem
                            key={option.value}
                            checked={selected.includes(option.value)}
                            onCheckedChange={() => toggle(option.value)}
                            onSelect={(event) => event.preventDefault()}
                            className="justify-between"
                        >
                            <span>{option.label}</span>
                            {typeof option.count === 'number' && (
                                <span className="text-xs text-muted-foreground">
                                    {option.count}
                                </span>
                            )}
                        </DropdownMenuCheckboxItem>
                    ))}
                    {hasActiveFilter && (
                        <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={() => onChange([])}>
                                Limpiar filtros
                            </DropdownMenuItem>
                        </>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    );
}
