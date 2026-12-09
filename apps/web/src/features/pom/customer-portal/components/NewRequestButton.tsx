import { Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { newRequestLabel, type ClientPortalOrganization } from '../../../../lib/portal';
import { Button } from '../../../../components/ui/button';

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
                {newRequestLabel(organizations)}
            </Link>
        </Button>
    );
}
