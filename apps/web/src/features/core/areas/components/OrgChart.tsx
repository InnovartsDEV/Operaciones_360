import { statusBadgeClass } from '@/lib/tone-colors';
import { EmptyState } from '@/components/empty-state';
import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Area, Member } from '@repo/shared';
import { Search, UserPlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { motion } from 'motion/react';
import { fadeUp } from '../../../../lib/motion';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../../../components/ui/card';
import { Switch } from '../../../../components/ui/switch';
import { SearchInput } from '../../../../components/search-input';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';

const membersQueryKey = ['members'] as const;

function initials(name: string) {
    return name
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('');
}

function MemberAvatar({ member }: { member: Member }) {
    if (member.user.image) {
        return (
            <img
                src={member.user.image}
                alt=""
                className="size-6 shrink-0 rounded-full object-cover"
            />
        );
    }
    return (
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-medium text-muted-foreground">
            {initials(member.user.name)}
        </span>
    );
}

function MemberRow({
    member,
    canUnassign,
    onUnassign,
}: {
    member: Member;
    canUnassign: boolean;
    onUnassign?: (memberId: string) => void;
}) {
    return (
        <li className="flex items-center gap-2">
            <MemberAvatar member={member} />
            <span className="min-w-0 flex-1 truncate text-xs">{member.user.name}</span>
            {canUnassign && (
                <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="size-5 text-muted-foreground hover:text-destructive"
                    onClick={() => onUnassign?.(member.id)}
                >
                    <X />
                    <span className="sr-only">Quitar de esta área</span>
                </Button>
            )}
        </li>
    );
}

export type OrgChartProps = {
    areas: Area[];
    members: Member[];
    canAssign: boolean;
};

export function OrgChart({ areas, members, canAssign }: OrgChartProps) {
    const queryClient = useQueryClient();
    const [manageArea, setManageArea] = useState<Area | null>(null);

    const assign = useMutation({
        mutationFn: ({ memberId, areaId }: { memberId: string; areaId: string | null }) =>
            apiClient.patch<Member>(`/api/members/${memberId}/area`, { areaId }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: membersQueryKey });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo actualizar la asignación.');
        },
    });

    const areaNames = useMemo(
        () => new Map(areas.map((area) => [area.id, area.name])),
        [areas],
    );

    const { byParent, roots, areaMembers, unassigned } = useMemo(() => {
        const byParent = new Map<string | null, Area[]>();
        const areaMembers = new Map<string, Member[]>();
        const unassigned: Member[] = [];

        for (const area of areas) {
            const siblings = byParent.get(area.parentId) ?? [];
            siblings.push(area);
            byParent.set(area.parentId, siblings);
        }

        for (const member of members) {
            if (member.areaId) {
                const list = areaMembers.get(member.areaId) ?? [];
                list.push(member);
                areaMembers.set(member.areaId, list);
            } else {
                unassigned.push(member);
            }
        }

        return { byParent, roots: byParent.get(null) ?? [], areaMembers, unassigned };
    }, [areas, members]);

    function renderNode(area: Area) {
        const children = byParent.get(area.id) ?? [];
        return (
            <div key={area.id} className="flex flex-col items-center">
                <AreaNode
                    area={area}
                    members={areaMembers.get(area.id) ?? []}
                    canAssign={canAssign}
                    onAssign={(memberId, areaId) => assign.mutate({ memberId, areaId })}
                    onManage={() => setManageArea(area)}
                />
                {children.length === 1 && (
                    <div className="flex flex-col items-center">
                        <div className="h-6 w-px bg-border" aria-hidden="true" />
                        {renderNode(children[0])}
                    </div>
                )}
                {children.length > 1 && (
                    <div className="flex flex-col items-center">
                        <div className="h-5 w-px bg-border" aria-hidden="true" />
                        <div className="flex items-start gap-6 border-t border-border pt-5">
                            {children.map((child) => (
                                <div key={child.id} className="flex flex-col items-center">
                                    <div className="-mt-5 h-5 w-px bg-border" aria-hidden="true" />
                                    {renderNode(child)}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        );
    }

    return (
        <motion.div
            variants={fadeUp}
            initial="hidden"
            animate="visible"
            className={
                unassigned.length > 0
                    ? 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]'
                    : undefined
            }
        >
            <div className="overflow-auto rounded-xl border border-border bg-muted/20 bg-[radial-gradient(circle,var(--border)_1px,transparent_1px)] bg-[size:18px_18px] p-6">
                {roots.length === 0 && unassigned.length === 0 && (
                    <EmptyState
                        className="rounded-none border-0 bg-background/70 py-10"
                        title="Sin organigrama"
                        description="Crea áreas y asígnales un área padre para armar el organigrama."
                    />
                )}

                {roots.length > 0 && (
                    <div className="flex min-w-fit items-start justify-center gap-6">
                        {roots.map(renderNode)}
                    </div>
                )}
            </div>

            {unassigned.length > 0 && (
                <aside className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-col gap-0.5">
                            <h2 className="text-sm font-medium text-foreground">Sin área</h2>
                            <p className="text-xs text-muted-foreground">
                                Miembros que todavía no pertenecen a ningún área.
                            </p>
                        </div>
                        <Badge variant="outline" className="shrink-0">
                            {unassigned.length}
                        </Badge>
                    </div>
                    <ul className="flex flex-col gap-2">
                        {unassigned.map((member) => (
                            <li
                                key={member.id}
                                className="flex items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-2"
                            >
                                <MemberAvatar member={member} />
                                <span className="min-w-0 flex-1 truncate text-xs font-medium">
                                    {member.user.name}
                                </span>
                            </li>
                        ))}
                    </ul>
                    {canAssign && (
                        <p className="text-xs text-muted-foreground">
                            Usa “Gestionar miembros” en un área para asignarlos.
                        </p>
                    )}
                </aside>
            )}

            {canAssign && (
                <AreaMembersDialog
                    area={manageArea}
                    members={members}
                    areaNames={areaNames}
                    pending={assign.isPending}
                    onAssign={(memberId, areaId) => assign.mutate({ memberId, areaId })}
                    onClose={() => setManageArea(null)}
                />
            )}
        </motion.div>
    );
}

function AreaMembersDialog({
    area,
    members,
    areaNames,
    pending,
    onAssign,
    onClose,
}: {
    area: Area | null;
    members: Member[];
    areaNames: Map<string, string>;
    pending: boolean;
    onAssign: (memberId: string, areaId: string | null) => void;
    onClose: () => void;
}) {
    const [search, setSearch] = useState('');
    const normalized = search
        .trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const sorted = [...members].sort((a, b) => {
        const aInArea = a.areaId === area?.id ? 0 : 1;
        const bInArea = b.areaId === area?.id ? 0 : 1;
        return aInArea - bInArea || a.user.name.localeCompare(b.user.name, 'es');
    });
    const visible = normalized
        ? sorted.filter((member) =>
              `${member.user.name} ${member.user.email}`
                  .normalize('NFD')
                  .replace(/[\u0300-\u036f]/g, '')
                  .toLowerCase()
                  .includes(normalized),
          )
        : sorted;
    const inAreaCount = area ? members.filter((member) => member.areaId === area.id).length : 0;

    return (
        <ResponsiveDialog open={!!area} onOpenChange={(open) => !open && onClose()}>
            <ResponsiveDialogContent size="form" className="flex max-h-[85vh] flex-col gap-4">
                {area && (
                    <>
                        <DialogHeader className="shrink-0">
                            <DialogTitle>Miembros de {area.name}</DialogTitle>
                            <DialogDescription>
                                Activa los miembros que pertenecen a esta área. Si un miembro estaba en
                                otra área, se mueve a esta.
                            </DialogDescription>
                        </DialogHeader>
                        <SearchInput
                            className="max-w-none shrink-0"
                            value={search}
                            onValueChange={setSearch}
                            placeholder="Buscar miembro por nombre o correo…"
                            aria-label="Buscar miembro"
                        />
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                            <span>
                                {inAreaCount} {inAreaCount === 1 ? 'miembro' : 'miembros'} en esta área
                            </span>
                            <span>Miembros activos con el switch</span>
                        </div>
                        <ul className="flex min-h-0 flex-1 flex-col divide-y divide-border overflow-y-auto rounded-lg border border-border">
                            {visible.length === 0 && (
                                <li className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-muted-foreground">
                                    <Search className="size-4" aria-hidden="true" />
                                    Sin miembros que coincidan.
                                </li>
                            )}
                            {visible.map((member) => {
                                const checked = member.areaId === area.id;
                                const currentArea = member.areaId
                                    ? areaNames.get(member.areaId) ?? 'Otra área'
                                    : 'Sin área';
                                return (
                                    <li
                                        key={member.id}
                                        className="flex items-center gap-3 px-3 py-2.5"
                                    >
                                        <MemberAvatar member={member} />
                                        <div className="flex min-w-0 flex-1 flex-col">
                                            <span className="truncate text-sm font-medium text-foreground">
                                                {member.user.name}
                                            </span>
                                            <span className="truncate text-xs text-muted-foreground">
                                                {member.user.email}
                                            </span>
                                        </div>
                                        {!checked && (
                                            <Badge
                                                variant="outline"
                                                className="hidden max-w-36 truncate sm:inline-flex"
                                            >
                                                {currentArea}
                                            </Badge>
                                        )}
                                        <Switch
                                            checked={checked}
                                            disabled={pending}
                                            onCheckedChange={(next) =>
                                                onAssign(member.id, next ? area.id : null)
                                            }
                                            aria-label={`${checked ? 'Quitar' : 'Agregar'} ${member.user.name} ${checked ? 'de' : 'a'} ${area.name}`}
                                        />
                                    </li>
                                );
                            })}
                        </ul>
                    </>
                )}
            </ResponsiveDialogContent>
        </ResponsiveDialog>
    );
}

function AreaNode({
    area,
    members,
    canAssign,
    onAssign,
    onManage,
}: {
    area: Area;
    members: Member[];
    canAssign: boolean;
    onAssign: (memberId: string, areaId: string | null) => void;
    onManage: () => void;
}) {
    return (
        <Card size="sm" className="w-60 shrink-0">
            <CardHeader>
                <div className="flex items-start justify-between gap-2">
                    <CardTitle className="min-w-0 text-sm">
                        <span className="block truncate">{area.name}</span>
                    </CardTitle>
                    <Badge variant="outline" className={statusBadgeClass(area.active) + ' shrink-0'}>
                        {area.active ? 'Activa' : 'Inactiva'}
                    </Badge>
                </div>
            </CardHeader>
            <CardContent>
                {members.length > 0 && (
                    <ul className="flex flex-col gap-1">
                        {members.map((member) => (
                            <MemberRow
                                key={member.id}
                                member={member}
                                canUnassign={canAssign}
                                onUnassign={(memberId) => onAssign(memberId, null)}
                            />
                        ))}
                    </ul>
                )}
                {members.length === 0 && (
                    <p className="text-xs text-muted-foreground">Sin miembros</p>
                )}
                {canAssign && (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-2 w-full justify-start"
                        onClick={onManage}
                    >
                        <UserPlus />
                        Gestionar miembros
                    </Button>
                )}
            </CardContent>
        </Card>
    );
}
