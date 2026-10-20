import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import {
    Card,
    CardAction,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';

export type RecordCardField = { label: string; value: ReactNode };

export function RecordCard({
    title,
    subtitle,
    badge,
    fields,
    actions,
    className,
    children,
}: {
    title: ReactNode;
    subtitle?: ReactNode;
    badge?: ReactNode;
    fields?: RecordCardField[];
    actions?: ReactNode;
    className?: string;
    children?: ReactNode;
}) {
    const visibleFields = fields?.filter((field) => field.value !== undefined && field.value !== null) ?? [];
    return (
        <Card size="sm" className={className}>
            <CardHeader>
                <CardTitle className="min-w-0 break-words">{title}</CardTitle>
                {subtitle && <CardDescription className="min-w-0 break-words">{subtitle}</CardDescription>}
                {badge && <CardAction>{badge}</CardAction>}
            </CardHeader>
            {(visibleFields.length > 0 || children) && (
                <CardContent className="flex flex-col gap-3">
                    {visibleFields.length > 0 && (
                        <dl className="flex w-full flex-col gap-1.5">
                            {visibleFields.map((field) => (
                                <div key={field.label} className="flex w-full items-start gap-3">
                                    <dt className="w-28 shrink-0 text-xs text-muted-foreground">{field.label}</dt>
                                    <dd className="min-w-0 flex-1 break-words">{field.value}</dd>
                                </div>
                            ))}
                        </dl>
                    )}
                    {children}
                </CardContent>
            )}
            {actions && (
                <CardFooter className={cn('flex-wrap justify-start gap-1 py-2')}>{actions}</CardFooter>
            )}
        </Card>
    );
}

export function RecordCardList({ className, children }: { className?: string; children: ReactNode }) {
    return <div className={cn('flex flex-col gap-3 md:hidden', className)}>{children}</div>;
}

export function DesktopOnly({ className, children }: { className?: string; children: ReactNode }) {
    return <div className={cn('hidden md:block', className)}>{children}</div>;
}
