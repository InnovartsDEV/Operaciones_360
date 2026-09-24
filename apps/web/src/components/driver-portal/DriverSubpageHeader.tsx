import { Link } from '@tanstack/react-router';
import { ChevronLeft } from 'lucide-react';

export function DriverSubpageHeader({ title, description }: { title: string; description?: string }) {
    return (
        <div className="flex flex-col gap-3">
            <Link
                to="/conductor/perfil"
                className="-ml-1 flex w-fit items-center gap-1 rounded-md py-1 pr-2 text-sm font-medium text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
                <ChevronLeft className="size-4" aria-hidden="true" />
                Perfil
            </Link>
            <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
                {description && <p className="text-sm text-muted-foreground">{description}</p>}
            </div>
        </div>
    );
}
