import type { CollectionEvidence } from '@repo/shared';
import { portalEvidencePhotoUrl } from '../../../../lib/collection-evidence';
import { CollectionEvidenceDetails } from '../../../../components/CollectionEvidenceDetails';
import { Section } from './PortalDetailParts';
import { usePortalTerms } from '../lib/portal-terms';

type PortalEvidenceSectionProps = {
    wasteRequestId: string;
    evidence: CollectionEvidence | null | undefined;
    sectionVariant?: 'card' | 'inline';
    title?: string;
};

export function PortalEvidenceSection({
    wasteRequestId,
    evidence,
    sectionVariant,
    title,
}: PortalEvidenceSectionProps) {
    const terms = usePortalTerms();
    if (!evidence || evidence.photos.length === 0) return null;
    return (
        <Section
            title={title ?? `Evidencias de la ${terms.pickup}`}
            hint="Registro fotográfico y datos del servicio realizado."
            variant={sectionVariant}
        >
            <CollectionEvidenceDetails
                evidence={evidence}
                showClient={false}
                photoUrl={(photoId) => portalEvidencePhotoUrl(wasteRequestId, photoId)}
            />
        </Section>
    );
}
