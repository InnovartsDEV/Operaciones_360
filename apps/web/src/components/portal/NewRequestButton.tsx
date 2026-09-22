import { Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { type ClientPortalOrganization } from '../../lib/portal';
import { Button } from '../ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '../ui/dropdown-menu';

export function NewRequestButton({
    organizations,
}: {
    organizations?: ClientPortalOrganization[];
}) {
    if (!organizations?.length) return null;

    if (organizations.length === 1) {
        return (
            <Button asChild size="sm">
                <Link
                    to="/solicitud/$orgSlug"
                    params={{ orgSlug: organizations[0].organizationSlug }}
                    target="_blank"
                    rel="noreferrer"
                >
                    <Plus />
                    Nueva solicitud
                </Link>
            </Button>
        );
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button size="sm">
                    <Plus />
                    Nueva solicitud
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                {organizations.map((org) => (
                    <DropdownMenuItem
                        key={org.organizationId}
                        onSelect={() =>
                            window.open(`/solicitud/${org.organizationSlug}`, '_blank', 'noreferrer')
                        }
                    >
                        {org.organizationName}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}