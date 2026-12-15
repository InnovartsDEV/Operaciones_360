import type { ClientPortalRequestServiceDetail, WasteRequest } from '@repo/shared';
import { PortalEvidenceSection } from './PortalEvidenceSection';
import { PortalWeighingSection } from './PortalWeighingSection';
import { usePortalTerms } from '../lib/portal-terms';

export function PortalServiceDetailsSections({
    wasteRequest,
    serviceDetails,
    sectionVariant,
}: {
    wasteRequest: WasteRequest;
    serviceDetails: ClientPortalRequestServiceDetail[] | undefined;
    sectionVariant?: 'card' | 'inline';
}) {
    const terms = usePortalTerms();
    const details = (serviceDetails ?? []).filter((detail) => detail.collectionEvidence || detail.weighing);
    if (details.length === 0) return null;
    const multiple = wasteRequest.services.filter((service) => service.status !== 'CANCELADO').length > 1;
    return (
        <>
            {details.map((detail) => {
                const service = wasteRequest.services.find((candidate) => candidate.id === detail.serviceId);
                const suffix =
                    multiple && service
                        ? ` · Vehículo ${service.requestSequence ?? ''}${service.vehiclePlate ? ` (${service.vehiclePlate})` : ''}`
                        : '';
                return (
                    <div key={detail.serviceId} className="contents">
                        <PortalEvidenceSection
                            wasteRequestId={wasteRequest.id}
                            evidence={detail.collectionEvidence}
                            sectionVariant={sectionVariant}
                            title={`Evidencias de la ${terms.pickup}${suffix}`}
                        />
                        <PortalWeighingSection
                            weighing={detail.weighing}
                            sectionVariant={sectionVariant}
                            title={`Pesaje en báscula${suffix}`}
                        />
                    </div>
                );
            })}
        </>
    );
}
