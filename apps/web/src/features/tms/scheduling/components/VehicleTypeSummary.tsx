import { memo } from 'react';
import { cn } from '@/lib/utils';
import { NO_VEHICLE_TYPE } from '../../../../lib/vehicle-cards';

const NUMBER_FORMAT = new Intl.NumberFormat('es-CO');

type VehicleTypeSummaryProps = {
    counts: ReadonlyMap<string, number>;
    typeName: (id: string) => string;
    selectedTypeId: string;
    onSelect: (typeId: string | null) => void;
};

function VehicleTypeSummaryComponent({ counts, typeName, selectedTypeId, onSelect }: VehicleTypeSummaryProps) {
    const entries = [...counts.entries()]
        .filter(([, count]) => count > 0)
        .map(([id, count]) => ({
            id,
            count,
            label: id === NO_VEHICLE_TYPE ? 'Sin tipo' : typeName(id),
        }))
        .sort((a, b) => {
            if (a.id === NO_VEHICLE_TYPE) return 1;
            if (b.id === NO_VEHICLE_TYPE) return -1;
            return b.count - a.count || a.label.localeCompare(b.label, 'es');
        });

    if (entries.length === 0) return null;

    return (
        <div
            role="group"
            aria-label="Resumen por tipo de vehículo"
            className="flex gap-2 overflow-x-auto pb-1"
        >
            {entries.map((entry) => {
                const selectable = entry.id !== NO_VEHICLE_TYPE;
                const pressed = selectable && selectedTypeId === entry.id;
                return (
                    <button
                        key={entry.id}
                        type="button"
                        disabled={!selectable}
                        aria-pressed={selectable ? pressed : undefined}
                        onClick={() => onSelect(pressed ? null : entry.id)}
                        className={cn(
                            'flex shrink-0 items-center gap-2 rounded-full border px-3 py-1 text-xs transition-colors',
                            pressed
                                ? 'border-primary bg-primary/10 text-primary'
                                : 'border-border bg-card text-foreground',
                            selectable ? 'hover:bg-muted' : 'cursor-default text-muted-foreground',
                        )}
                    >
                        <span>{entry.label}</span>
                        <span className="font-semibold tabular-nums">{NUMBER_FORMAT.format(entry.count)}</span>
                    </button>
                );
            })}
        </div>
    );
}

export const VehicleTypeSummary = memo(VehicleTypeSummaryComponent);
