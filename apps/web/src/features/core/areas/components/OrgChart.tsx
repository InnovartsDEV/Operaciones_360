import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Area, Member } from '@repo/shared';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { motion } from 'motion/react';
import { fadeUp } from '../../../../lib/motion';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../../../components/ui/card';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '../../../../components/ui/select';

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

function MemberPicker({
    members,
    value,
    onChange,
    placeholder,
}: {
    members: Member[];
    value: string;
    onChange: (memberId: string) => void;
    placeholder: string;
}) {
    return (
        <Select value={value} onValueChange={onChange}>
            <SelectTrigger size="sm" className="w-full text-xs">
                <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent>
                {members.length === 0 && (
                    <div className="px-2 py-1.5 text-xs text-muted-foreground">No hay miembros disponibles</div>
                )}
                {members.map((member) => (
                    <SelectItem key={member.id} value={member.id}>
                        {member.user.name}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

export type OrgChartProps = {
    areas: Area[];
    members: Member[];
    canAssign: boolean;
};

export function OrgChart({ areas, members, canAssign }: OrgChartProps) {
    const queryClient = useQueryClient();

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
                    unassigned={unassigned}
                    canAssign={canAssign}
                    onAssign={(memberId, areaId) => assign.mutate({ memberId, areaId })}
                />
                {children.length > 0 && (
                    <div className="flex flex-col items-center">
                        <div className="h-5 w-px bg-border" aria-hidden="true" />
                        <div className="flex items-start gap-8 border-t border-border pt-5">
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
            className="overflow-x-auto rounded-lg border border-border bg-background p-6"
        >
            {roots.length === 0 && unassigned.length === 0 && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                    Crea áreas y asígnales un área padre para armar el organigrama.
                </p>
            )}

            {roots.length > 0 && (
                <div className="flex items-start justify-center gap-10">{roots.map(renderNode)}</div>
            )}

            {unassigned.length > 0 && (
                <div className="mt-10">
                    <h2 className="text-sm font-medium text-foreground">Sin área</h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                        Miembros que todavía no pertenecen a ningún área.
                    </p>
                    <ul className="mt-3 flex flex-wrap gap-2">
                        {unassigned.map((member) => (
                            <li
                                key={member.id}
                                className="flex items-center gap-2 rounded-md border border-border bg-card px-2 py-1.5"
                            >
                                <MemberAvatar member={member} />
                                <span className="text-xs">{member.user.name}</span>
                                {canAssign && (
                                    <UnassignedPicker
                                        areas={areas}
                                        onAssign={(areaId) => assign.mutate({ memberId: member.id, areaId })}
                                    />
                                )}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </motion.div>
    );
}

function AreaNode({
    area,
    members,
    unassigned,
    canAssign,
    onAssign,
}: {
    area: Area;
    members: Member[];
    unassigned: Member[];
    canAssign: boolean;
    onAssign: (memberId: string, areaId: string | null) => void;
}) {
    const [pick, setPick] = useState('none');

    return (
        <Card size="sm" className="min-w-47.5">
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                    <span className="truncate">{area.name}</span>
                </CardTitle>
                <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] text-muted-foreground">{area.code}</span>
                    <Badge variant={area.active ? 'default' : 'outline'}>{area.active ? 'Activa' : 'Inactiva'}</Badge>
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
                {canAssign && unassigned.length > 0 && (
                    <div className="mt-2 border-t border-border pt-2">
                        <MemberPicker
                            members={unassigned}
                            value={pick}
                            placeholder="Asignar miembro…"
                            onChange={(memberId) => {
                                setPick('none');
                                onAssign(memberId, area.id);
                            }}
                        />
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

function UnassignedPicker({
    areas,
    onAssign,
}: {
    areas: Area[];
    onAssign: (areaId: string) => void;
}) {
    const [pick, setPick] = useState('none');

    return (
        <Select
            value={pick}
            onValueChange={(areaId) => {
                if (areaId === 'none') return;
                setPick('none');
                onAssign(areaId);
            }}
        >
            <SelectTrigger size="sm" className="h-6 w-28 text-xs">
                <SelectValue placeholder="Asignar a…" />
            </SelectTrigger>
            <SelectContent>
                {areas.length === 0 && (
                    <div className="px-2 py-1.5 text-xs text-muted-foreground">No hay áreas</div>
                )}
                {areas.map((area) => (
                    <SelectItem key={area.id} value={area.id}>
                        {area.name}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}
