import type { Role } from '@repo/shared';
import { CreateMemberAccountForm } from './CreateMemberAccountForm';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../ui/tabs';

// import { useMemo, useState, type FormEvent } from 'react';
// import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// import { AlertCircle, Search, UserRound } from 'lucide-react';
// import { toast } from 'sonner';
// import { apiClient, ApiError } from '../../lib/api-client';
// import { Button } from '../ui/button';
// import { Input } from '../ui/input';
// import { Label } from '../ui/label';
// import { Badge } from '../ui/badge';
// import { Skeleton } from '../ui/skeleton';
// import { Alert, AlertDescription } from '../ui/alert';
// import { DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
// import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
// import { useOnlineStatus } from '../../hooks/use-online-status';

// type UserSearchResult = {
//     id: string;
//     name: string;
//     email: string;
// };

export function AddMemberForm({
    roles,
    onDone,
}: {
    roles: Role[] | undefined;
    onDone: () => void;
}) {
    // const isOnline = useOnlineStatus();
    // const queryClient = useQueryClient();
    // const [query, setQuery] = useState('');
    // const [selected, setSelected] = useState<UserSearchResult | null>(null);
    // const [role, setRole] = useState('member');

    // const search = useQuery({
    //     queryKey: ['user-search', query],
    //     queryFn: () => apiClient.get<UserSearchResult[]>(`/api/members/search?q=${encodeURIComponent(query)}`),
    //     enabled: query.trim().length >= 2,
    // });

    // const results = useMemo(
    //     () => (search.data ?? []).filter((user) => user.id !== selected?.id),
    //     [search.data, selected],
    // );

    // const addMember = useMutation({
    //     mutationFn: async () => {
    //         if (!selected) throw new Error('Elige un usuario.');
    //         return apiClient.post('/api/members', { userId: selected.id, role });
    //     },
    //     onSuccess: async () => {
    //         toast.success('Miembro agregado.');
    //         await queryClient.invalidateQueries({ queryKey: ['members'] });
    //         await queryClient.invalidateQueries({ queryKey: ['invitations'] });
    //         onDone();
    //     },
    //     onError: (error) => {
    //         toast.error((error as { message?: string }).message ?? 'No se pudo agregar al miembro.');
    //     },
    // });

    // function handleSubmit(e: FormEvent) {
    //     e.preventDefault();
    //     addMember.mutate();
    // }

    return (
        <Tabs defaultValue="new" className="flex flex-col gap-4">
            <TabsList variant={"line"}>
                {/* <TabsTrigger value="existing">Usuarios existentes</TabsTrigger> */}
                <TabsTrigger value="new">Crear cuenta nueva</TabsTrigger>
            </TabsList>

            {/* <TabsContent value="existing" className="flex flex-col gap-4 pt-2">
                <DialogHeader>
                    <DialogTitle>Agregar usuario registrado</DialogTitle>
                    <DialogDescription>
                        Busca un usuario registrado por su correo para agregarlo a la organización.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {addMember.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(addMember.error as { message?: string }).message ?? 'No se pudo agregar al miembro.'}
                        </AlertDescription>
                    </Alert>
                )}

                <div className="grid gap-2">
                    <Label htmlFor="member-search">Buscar usuario</Label>
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            id="member-search"
                            type="search"
                            placeholder="correo@ejemplo.com"
                            autoComplete="off"
                            className="pl-9"
                            value={query}
                            onChange={(e) => {
                                setQuery(e.target.value);
                                setSelected(null);
                            }}
                        />
                    </div>
                </div>

                {query.trim().length >= 2 && (
                    <div className="flex flex-col gap-1.5">
                        {search.isPending && <Skeleton className="h-9 w-full" />}
                        {search.error && (
                            <p className="text-sm text-destructive">
                                {(search.error as ApiError).message ?? 'No se pudo buscar.'}
                            </p>
                        )}
                        {!search.isPending && !search.error && results.length === 0 && (
                            <p className="text-sm text-muted-foreground">Sin resultados.</p>
                        )}
                        {results.map((user) => (
                            <button
                                key={user.id}
                                type="button"
                                onClick={() => setSelected(user)}
                                className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-left text-sm hover:bg-muted/50"
                            >
                                <UserRound className="size-4 shrink-0 text-muted-foreground" />
                                <span className="min-w-0">
                                    <span className="block truncate font-medium">{user.name}</span>
                                    <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
                                </span>
                            </button>
                        ))}
                    </div>
                )}

                {selected && (
                    <div className="flex items-center gap-2 rounded-lg border border-border px-3 py-2">
                        <UserRound className="size-4 shrink-0 text-muted-foreground" />
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{selected.name}</p>
                            <p className="truncate text-xs text-muted-foreground">{selected.email}</p>
                        </div>
                        <Badge variant="outline">Seleccionado</Badge>
                    </div>
                )}

                <div className="grid gap-2">
                    <Label htmlFor="add-role">Rol</Label>
                    <Select value={role} onValueChange={setRole}>
                        <SelectTrigger id="add-role" className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {roles?.map((item) => (
                                <SelectItem key={item.name} value={item.name}>
                                    {item.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={!selected || addMember.isPending || !isOnline}>
                        {addMember.isPending ? 'Agregando…' : 'Agregar miembro'}
                    </Button>
                </div>
                </form>
            </TabsContent> */}

            <TabsContent value="new" className="pt-2">
                <CreateMemberAccountForm roles={roles} onDone={onDone} />
            </TabsContent>
        </Tabs>
    );
}
