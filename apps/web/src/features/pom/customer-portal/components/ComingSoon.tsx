import type { LucideIcon } from 'lucide-react';

export function ComingSoon({
    icon: Icon,
    title,
    description,
}: {
    icon: LucideIcon;
    title: string;
    description: string;
}) {
    return (
        <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-4 rounded-lg border border-dashed border-border py-16 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-muted">
                <Icon className="size-6 text-muted-foreground" />
            </div>
            <div className="flex flex-col gap-1.5">
                <h1 className="text-xl font-semibold text-foreground">{title}</h1>
                <p className="mx-auto max-w-sm text-sm text-muted-foreground">{description}</p>
            </div>
        </div>
    );
}