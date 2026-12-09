import type { Role } from '@repo/shared';
import { CreateMemberAccountForm } from './CreateMemberAccountForm';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../../../../components/ui/tabs';

export function AddMemberForm({
    roles,
    onDone,
}: {
    roles: Role[] | undefined;
    onDone: () => void;
}) {
    return (
        <Tabs defaultValue="new" className="flex flex-col gap-4">
            <TabsList variant={"line"}>
                <TabsTrigger value="new">Crear cuenta nueva</TabsTrigger>
            </TabsList>

            <TabsContent value="new" className="pt-2">
                <CreateMemberAccountForm roles={roles} onDone={onDone} />
            </TabsContent>
        </Tabs>
    );
}
