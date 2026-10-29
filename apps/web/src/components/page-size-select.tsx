import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from './ui/select';
import { PAGE_SIZE_OPTIONS } from '@/lib/page-size';

type PageSizeSelectProps = {
    value: number;
    onChange: (value: number) => void;
    id?: string;
    className?: string;
};

export function PageSizeSelect({ value, onChange, id = 'page-size', className }: PageSizeSelectProps) {
    return (
        <Select value={String(value)} onValueChange={(next) => onChange(Number(next))}>
            <SelectTrigger id={id} size="sm" className={className ?? 'w-20'}>
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {PAGE_SIZE_OPTIONS.map((size) => (
                    <SelectItem key={size} value={String(size)}>
                        {size}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}
