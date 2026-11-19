import { useRouterState } from '@tanstack/react-router';
import { CircleHelp } from 'lucide-react';
import { manualHref } from '../lib/manual-links';
import { Button } from './ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';

export function HelpButton() {
    const pathname = useRouterState({ select: (s) => s.location.pathname });
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="size-11" asChild>
                    <a href={manualHref(pathname)} target="_blank" rel="noopener" aria-label="Ayuda">
                        <CircleHelp className="size-5" />
                    </a>
                </Button>
            </TooltipTrigger>
            <TooltipContent>Ayuda · abre el manual en otra pestaña</TooltipContent>
        </Tooltip>
    );
}
