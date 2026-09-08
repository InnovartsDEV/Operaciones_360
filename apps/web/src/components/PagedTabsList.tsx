import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react';
import { Button } from './ui/button';
import { TabsList, TabsTrigger } from './ui/tabs';
import { useMediaQuery } from '../hooks/use-media-query';

interface PagedTab {
    id: string;
    label: string;
    icon: LucideIcon;
}

interface PagedTabsListProps {
    tabs: PagedTab[];
    value: string;
    perPage?: number;
    className?: string;
}

function pageForValue(tabs: PagedTab[], value: string, perPage: number) {
    const activeIndex = tabs.findIndex((t) => t.id === value);
    return activeIndex >= 0 ? Math.floor(activeIndex / perPage) : 0;
}

export function PagedTabsList({ tabs, value, perPage = 3, className }: PagedTabsListProps) {
    const isCompact = useMediaQuery('(max-width: 1023px)');
    const pageCount = Math.ceil(tabs.length / perPage);

    const [manualPage, setManualPage] = useState<number | null>(null);
    const [trackedValue, setTrackedValue] = useState(value);
    const [direction, setDirection] = useState(0);

    if (value !== trackedValue) {
        setTrackedValue(value);
        setManualPage(null);
    }

    const page = Math.min(manualPage ?? pageForValue(tabs, value, perPage), pageCount - 1);

    const goToPage = (next: number) => {
        setDirection(next > page ? 1 : -1);
        setManualPage(next);
    };

    if (!isCompact || tabs.length <= perPage) {
        return (
            <TabsList className={className}>
                {tabs.map((t) => (
                    <TabsTrigger key={t.id} value={t.id}>
                        <t.icon className="size-3.5" />
                        {t.label}
                    </TabsTrigger>
                ))}
            </TabsList>
        );
    }

    const visible = tabs.slice(page * perPage, page * perPage + perPage);
    const hasPrev = page > 0;
    const hasNext = page < pageCount - 1;

    return (
        <div className="flex items-center gap-1">
            {hasPrev ? (
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0"
                    aria-label="Tabs anteriores"
                    onClick={() => goToPage(Math.max(0, page - 1))}
                >
                    <ChevronLeft className="size-4 animate-bounce motion-reduce:animate-none" />
                </Button>
            ) : (
                <span className="size-8 shrink-0" aria-hidden="true" />
            )}
            <div className="relative w-full overflow-hidden">
                <AnimatePresence mode="popLayout" initial={false} custom={direction}>
                    <motion.div
                        key={page}
                        custom={direction}
                        initial={{ x: direction * 24, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        exit={{ x: direction * -24, opacity: 0 }}
                        transition={{ duration: 0.18, ease: 'easeOut' }}
                    >
                        <TabsList className={`grid w-full grid-cols-3 ${className ?? ''}`}>
                            {visible.map((t) => (
                                <TabsTrigger key={t.id} value={t.id} className="min-w-0">
                                    <t.icon className="size-3.5 shrink-0" />
                                    <span className="truncate">{t.label}</span>
                                </TabsTrigger>
                            ))}
                        </TabsList>
                    </motion.div>
                </AnimatePresence>
            </div>
            {hasNext ? (
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0"
                    aria-label="Siguientes tabs"
                    onClick={() => goToPage(Math.min(pageCount - 1, page + 1))}
                >
                    <ChevronRight className="size-4 animate-bounce motion-reduce:animate-none" />
                </Button>
            ) : (
                <span className="size-8 shrink-0" aria-hidden="true" />
            )}
        </div>
    );
}
