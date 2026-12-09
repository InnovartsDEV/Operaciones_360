import { Factory, Layers } from 'lucide-react';
import { extensionPoint, lazyRowActionDialog } from '../../lib/extensions';

extensionPoint('clients.row-actions').register({
    id: 'waste.client-generators',
    order: 40,
    module: 'WASTE',
    label: 'Generadores',
    icon: Factory,
    Dialog: lazyRowActionDialog(() =>
        import('./generators/components/ClientGeneratorsDialog').then((m) => m.ClientGeneratorsDialog),
    ),
});

extensionPoint('disposal-sites.row-actions').register({
    id: 'waste.disposal-site-treatments',
    order: 10,
    module: 'WASTE',
    label: 'Residuos y tratamientos',
    icon: Layers,
    Dialog: lazyRowActionDialog(() =>
        import('./disposal-site-links/components/DisposalSiteTreatmentsAction').then(
            (m) => m.DisposalSiteTreatmentsAction,
        ),
    ),
});
