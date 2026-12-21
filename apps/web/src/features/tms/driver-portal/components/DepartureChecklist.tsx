import type { DriverAppChecklistItem } from '@repo/shared';
import { CHECKED_BOX_CLASS, CHECKED_ROW_CLASS, type DepartureChecklistValue } from '../lib/departure-checklist';
import { cn } from '../../../../lib/utils';
import { Checkbox } from '../../../../components/ui/checkbox';

export function DepartureChecklist({
    items,
    value,
    onChange,
    disabled = false,
}: {
    items: readonly DriverAppChecklistItem[];
    value: DepartureChecklistValue;
    onChange?: (value: DepartureChecklistValue) => void;
    disabled?: boolean;
}) {
    return (
        <ul className="flex flex-col gap-2">
            {items.map((item) => {
                const checked = value[item.key] === true;
                return (
                    <li key={item.key}>
                        <label
                            className={cn(
                                'flex items-center gap-3 rounded-lg border border-border px-3 py-3 transition-colors',
                                disabled ? 'cursor-default' : 'cursor-pointer',
                                checked && CHECKED_ROW_CLASS,
                            )}
                        >
                            <Checkbox
                                checked={checked}
                                disabled={disabled}
                                onCheckedChange={(next) => onChange?.({ ...value, [item.key]: next === true })}
                                className={CHECKED_BOX_CLASS}
                            />
                            <span
                                className={cn(
                                    'text-sm text-foreground transition-colors',
                                    checked && 'text-green-800 line-through decoration-green-700/60 dark:text-green-300',
                                )}
                            >
                                {item.label}
                            </span>
                        </label>
                    </li>
                );
            })}
        </ul>
    );
}
