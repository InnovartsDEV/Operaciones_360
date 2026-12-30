import type { ComponentProps } from 'react';
import { Command, CommandInput } from '@/components/ui/command';
import { cn } from '@/lib/utils';

export function SearchInput({
    className,
    ...props
}: Omit<ComponentProps<typeof CommandInput>, 'className'> & { className?: string }) {
    return (
        <div className={cn('w-full max-w-sm', className)}>
            <Command
                shouldFilter={false}
                className="h-auto w-full gap-1 rounded-lg! bg-transparent p-0"
            >
                <CommandInput {...props} />
            </Command>
        </div>
    );
}
