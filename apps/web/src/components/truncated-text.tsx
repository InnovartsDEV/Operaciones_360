import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export function TruncatedText({
    value,
    width = 'max-w-40',
    className,
    fallback = '—',
}: {
    value: string | null | undefined;
    width?: string;
    className?: string;
    fallback?: string;
}) {
    const ref = useRef<HTMLSpanElement>(null);
    const [isTruncated, setIsTruncated] = useState(false);
    const text = value?.trim() ? value : fallback;

    useEffect(() => {
        const element = ref.current;
        if (!element) return;
        const measure = () => setIsTruncated(element.scrollWidth > element.clientWidth);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
    }, [text]);

    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <span
                    ref={ref}
                    tabIndex={isTruncated ? 0 : undefined}
                    className={cn('block truncate', width, className)}
                >
                    {text}
                </span>
            </TooltipTrigger>
            {isTruncated && (
                <TooltipContent className="max-w-sm break-words">{text}</TooltipContent>
            )}
        </Tooltip>
    );
}
