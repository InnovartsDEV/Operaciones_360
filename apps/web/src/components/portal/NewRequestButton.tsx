import { Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { type ClientPortalOrganization } from '../../lib/portal';
import { Button } from '../ui/button';

export function NewRequestButton({
    organizations,
}: {
    organizations?: ClientPortalOrganization[];
}) {
    if (!organizations?.length) return null;

    return (
        <Button asChild size="sm">
            <Link to="/portal/solicitudes/nueva">
                <Plus />
                Nueva solicitud
            </Link>
        </Button>
    );
}
