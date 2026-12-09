import { Suspense } from 'react';
import { useExtensions } from '../lib/extensions';

export function ExtensionToolbar({ point }: { point: 'clients.toolbar' }) {
    const extensions = useExtensions(point);
    return extensions.map((item) => (
        <Suspense key={item.id} fallback={null}>
            <item.Component />
        </Suspense>
    ));
}
