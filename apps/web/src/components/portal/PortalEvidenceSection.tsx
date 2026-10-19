import type { CollectionEvidence } from '@repo/shared';
import { portalEvidencePhotoUrl } from '../../lib/collection-evidence';
import { CollectionEvidenceDetails } from '../CollectionEvidenceDetails';
import { Section } from './PortalDetailParts';

type PortalEvidenceSectionProps = {
    wasteRequestId: string;
    evidence: CollectionEvidence | null | undefined;
};

export function PortalEvidenceSection({ wasteRequestId, evidence }: PortalEvidenceSectionProps) {
    if (!evidence || evidence.photos.length === 0) return null;
    return (
        <Section title="Evidencias de la recolección">
            <CollectionEvidenceDetails
                evidence={evidence}
                showClient={false}
                photoUrl={(photoId) => portalEvidencePhotoUrl(wasteRequestId, photoId)}
            />
        </Section>
    );
}
