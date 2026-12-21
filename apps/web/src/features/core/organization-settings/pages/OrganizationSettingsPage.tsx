import { useState } from 'react';
import { AppLayout } from '../../../../components/AppLayout';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../../../components/ui/tabs';
import { usePermissions } from '../../../../lib/permissions';
import { DriverAppSettingsForm } from '../components/DriverAppSettingsForm';
import { SequenceSettingsForm } from '../components/SequenceSettingsForm';
import { TicketSettingsForm } from '../components/TicketSettingsForm';

type SettingsTab = 'sequences' | 'ticket' | 'driver-app';

export function OrganizationSettingsPage() {
    const { hasModule } = usePermissions();
    const [tab, setTab] = useState<SettingsTab>('sequences');
    const hasWeighing = hasModule('WEIGHING');
    const activeTab = tab === 'ticket' && !hasWeighing ? 'sequences' : tab;

    return (
        <AppLayout
            breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Ajustes de la empresa' }]}
        >
            <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-semibold text-foreground">Ajustes de la empresa</h1>
                <p className="text-sm text-muted-foreground">
                    Configura cómo trabaja esta empresa: consecutivos, tiquete y app del conductor.
                </p>
            </div>
            <Tabs value={activeTab} onValueChange={(value) => setTab(value as SettingsTab)}>
                <TabsList variant="line">
                    <TabsTrigger value="sequences">Consecutivos</TabsTrigger>
                    {hasWeighing && <TabsTrigger value="ticket">Tiquete</TabsTrigger>}
                    <TabsTrigger value="driver-app">App del conductor</TabsTrigger>
                </TabsList>
                <TabsContent value="sequences">
                    <SequenceSettingsForm />
                </TabsContent>
                {hasWeighing && (
                    <TabsContent value="ticket">
                        <TicketSettingsForm />
                    </TabsContent>
                )}
                <TabsContent value="driver-app">
                    <DriverAppSettingsForm />
                </TabsContent>
            </Tabs>
        </AppLayout>
    );
}
