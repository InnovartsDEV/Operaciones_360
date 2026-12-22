import { Plug, Receipt } from 'lucide-react';
import { extensionPoint, lazyComponent, lazyRowActionDialog } from '../../lib/extensions';

extensionPoint('clients.row-actions').register({
    id: 'integrations.siesa-account-statement',
    order: 10,
    integration: 'SIESA',
    permission: ['siesa', 'read'],
    label: 'Estado de cuenta',
    icon: Receipt,
    Dialog: lazyRowActionDialog(() =>
        import('./siesa/components/ClientAccountStatementSheet').then((m) => m.ClientAccountStatementSheet),
    ),
});

extensionPoint('clients.toolbar').register({
    id: 'integrations.siesa-sync',
    order: 10,
    integration: 'SIESA',
    permission: ['siesa', 'sync'],
    Component: lazyComponent(() => import('./siesa/components/SiesaSyncButton').then((m) => m.SiesaSyncButton)),
});

extensionPoint('organizations.row-actions').register({
    id: 'integrations.organization-integrations',
    order: 40,
    superAdminOnly: true,
    label: 'Integraciones',
    icon: Plug,
    Dialog: lazyRowActionDialog(() =>
        import('./organization/components/OrganizationIntegrationsDialog').then(
            (m) => m.OrganizationIntegrationsDialog,
        ),
    ),
});
