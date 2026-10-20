import { Fragment, useEffect, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { EllipsisVertical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export type RowAction = {
    label: string;
    icon?: LucideIcon;
    onSelect: () => void;
    disabled?: boolean;
    destructive?: boolean;
    separatorBefore?: boolean;
};

const CLOSE_DELAY_MS = 250;

function supportsHover() {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

function isEditingTarget(element: Element | null) {
    if (!element) return false;
    const tag = element.tagName.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
    return 'isContentEditable' in element && element.isContentEditable;
}

export function RowActions({
    items,
    label = 'Acciones de la fila',
}: {
    items: RowAction[];
    label?: string;
}) {
    const [open, setOpen] = useState(false);
    const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pointerInsideContent = useRef(false);

    const cancelClose = () => {
        if (closeTimer.current) {
            clearTimeout(closeTimer.current);
            closeTimer.current = null;
        }
    };

    const scheduleClose = () => {
        cancelClose();
        closeTimer.current = setTimeout(() => {
            closeTimer.current = null;
            if (pointerInsideContent.current) return;
            pointerInsideContent.current = false;
            setOpen(false);
        }, CLOSE_DELAY_MS);
    };

    useEffect(() => {
        return () => {
            if (closeTimer.current) clearTimeout(closeTimer.current);
        };
    }, []);

    if (items.length === 0) return null;

    return (
        <span
            className="inline-flex"
            onPointerEnter={() => {
                if (!supportsHover()) return;
                if (isEditingTarget(document.activeElement)) return;
                cancelClose();
                setOpen(true);
            }}
            onPointerLeave={() => {
                if (!supportsHover()) return;
                scheduleClose();
            }}
        >
            <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={label}>
                        <EllipsisVertical />
                        <span className="sr-only">{label}</span>
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                    side="right"
                    align="start"
                    className="w-52"
                    onPointerEnter={() => {
                        pointerInsideContent.current = true;
                        cancelClose();
                    }}
                    onPointerLeave={() => {
                        pointerInsideContent.current = false;
                        scheduleClose();
                    }}
                >
                    {items.map((item, index) => (
                        <Fragment key={`${item.label}-${index}`}>
                            {item.separatorBefore ? <DropdownMenuSeparator /> : null}
                            <DropdownMenuItem
                                variant={item.destructive ? 'destructive' : 'default'}
                                disabled={item.disabled}
                                onSelect={item.onSelect}
                            >
                                {item.icon ? <item.icon /> : null}
                                {item.label}
                            </DropdownMenuItem>
                        </Fragment>
                    ))}
                </DropdownMenuContent>
            </DropdownMenu>
        </span>
    );
}
