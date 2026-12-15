import { sanitizeDigits } from '@/lib/input-masks';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateDriverCrewMember, CrewMemberDraft, DriverCrewMember } from '@repo/shared';
import { ChevronDown, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '@/lib/api-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TruncatedText } from '@/components/truncated-text';
import { RowActions } from '@/components/row-actions';
import { schedulingKeys } from '../api/query-keys';
import { useDriverCrewMembers, useDrivers } from '../api/hooks';
import { mergeCrew } from '../lib/crew';

export function CrewEditor({
    crew,
    onChange,
    collapsibleAdd = false,
}: {
    crew: CrewMemberDraft[];
    onChange: (crew: CrewMemberDraft[]) => void;
    collapsibleAdd?: boolean;
}) {
    const [manual, setManual] = useState({ name: '', documentNumber: '', role: '', email: '' });
    const [catalogSearch, setCatalogSearch] = useState('');
    const [addOpen, setAddOpen] = useState(!collapsibleAdd);

    const queryClient = useQueryClient();
    const { data: catalog } = useDriverCrewMembers();
    const { data: drivers } = useDrivers();
    const driverNameById = new Map((drivers ?? []).map((d) => [d.id, d.name]));

    const filteredCatalog = (catalog ?? []).filter((member) => {
        const term = catalogSearch.trim().toLowerCase();
        if (!term) return true;
        return member.name.toLowerCase().includes(term) || member.documentNumber.includes(term);
    });

    const createCatalogMember = useMutation({
        mutationFn: (member: CreateDriverCrewMember) =>
            apiClient.post<DriverCrewMember>('/api/crew-members', member),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.driverCrewMembers() });
        },
    });

    function removeMember(index: number) {
        onChange(crew.filter((_, i) => i !== index));
    }

    async function addManual() {
        if (!manual.name.trim() || !manual.documentNumber.trim()) return;
        const name = manual.name.trim();
        const documentNumber = manual.documentNumber.trim();
        const role = manual.role.trim() || null;
        const email = manual.email.trim() || null;

        onChange(mergeCrew(crew, [{ name, documentNumber, role, email }]));
        setManual({ name: '', documentNumber: '', role: '', email: '' });

        const alreadyInCatalog = (catalog ?? []).some((m) => m.documentNumber === documentNumber);
        if (!alreadyInCatalog) {
            try {
                await createCatalogMember.mutateAsync({ name, documentNumber, role, email, driverId: null });
            } catch (error) {
                if (!(error instanceof ApiError && error.statusCode === 409)) {
                    toast.error(
                        (error as ApiError).message ?? 'No se pudo registrar el tripulante en el catálogo de conductores.',
                    );
                }
            }
        }
    }

    function toggleCatalogMember(member: {
        name: string;
        documentNumber: string;
        role: string | null;
        email?: string | null;
    }) {
        const alreadyIn = crew.some((m) => m.documentNumber === member.documentNumber);
        if (alreadyIn) {
            onChange(crew.filter((m) => m.documentNumber !== member.documentNumber));
        } else {
            onChange(mergeCrew(crew, [member]));
        }
    }

    const addPanel = (
        <div className="grid gap-3">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto] lg:items-end">
                <div className="grid gap-1.5">
                    <Label htmlFor="crew-manual-name">Nombre</Label>
                    <Input
                        id="crew-manual-name"
                        value={manual.name}
                        onChange={(e) => setManual({ ...manual, name: e.target.value })}
                    />
                </div>
                <div className="grid gap-1.5">
                    <Label htmlFor="crew-manual-document">Cédula</Label>
                    <Input
                        id="crew-manual-document"
                        maxLength={11}
                        value={manual.documentNumber}
                        inputMode="numeric"
                        onChange={(e) => setManual({ ...manual, documentNumber: sanitizeDigits(e.target.value, 11) })}
                    />
                </div>
                <div className="grid gap-1.5">
                    <Label htmlFor="crew-manual-role">Rol (opcional)</Label>
                    <Input
                        id="crew-manual-role"
                        placeholder="Ej: Ayudante"
                        value={manual.role}
                        onChange={(e) => setManual({ ...manual, role: e.target.value })}
                    />
                </div>
                <div className="grid gap-1.5">
                    <Label htmlFor="crew-manual-email">Correo (opcional)</Label>
                    <Input
                        id="crew-manual-email"
                        type="email"
                        placeholder="correo@ejemplo.com"
                        value={manual.email}
                        onChange={(e) => setManual({ ...manual, email: e.target.value })}
                    />
                </div>
                <Button
                    type="button"
                    variant="outline"
                    disabled={!manual.name.trim() || !manual.documentNumber.trim() || createCatalogMember.isPending}
                    onClick={addManual}
                >
                    <Plus />
                    Agregar
                </Button>
            </div>
            <p className="text-muted-foreground text-xs">
                Sin correo no se le podrá notificar a ese tripulante cuando se le asigne un servicio o ruta fija.
            </p>

            {!!catalog?.length && (
                <div className="grid gap-2">
                    <Label>Elegir de la tripulación registrada</Label>
                    <Input
                        placeholder="Buscar por nombre o cédula…"
                        value={catalogSearch}
                        onChange={(e) => setCatalogSearch(e.target.value)}
                    />
                    <div className="max-h-40 overflow-y-auto rounded-md border border-border">
                        {filteredCatalog.length === 0 && (
                            <p className="p-3 text-sm text-muted-foreground">Sin resultados.</p>
                        )}
                        {filteredCatalog.map((member) => (
                            <label
                                key={member.id}
                                className="flex cursor-pointer items-center gap-2 border-b border-border px-3 py-2 text-sm last:border-b-0 hover:bg-accent"
                            >
                                <Checkbox
                                    checked={crew.some((m) => m.documentNumber === member.documentNumber)}
                                    onCheckedChange={() => toggleCatalogMember(member)}
                                />
                                <span className="flex-1">
                                    {member.name}{' '}
                                    <span className="text-muted-foreground">({member.documentNumber})</span>
                                </span>
                                <Badge variant="outline">
                                    {member.driverId ? driverNameById.get(member.driverId) ?? '—' : 'Sin asignar'}
                                </Badge>
                            </label>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );

    return (
        <div className="grid gap-3">
            <Label>Tripulación ({crew.length})</Label>
            <div className="rounded-lg border border-border">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Acciones</TableHead>
                            <TableHead>Nombre</TableHead>
                            <TableHead>Cédula</TableHead>
                            <TableHead>Rol</TableHead>
                            <TableHead>Correo</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {crew.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={5} className="text-center text-sm text-muted-foreground">
                                    No hay tripulación registrada.
                                </TableCell>
                            </TableRow>
                        ) : (
                            crew.map((member, index) => (
                                <TableRow key={index}>
                                    <TableCell>
                                        <RowActions
                                            label="Acciones del tripulante"
                                            items={[
                                                {
                                                    label: 'Quitar de la tripulación',
                                                    icon: X,
                                                    destructive: true,
                                                    onSelect: () => removeMember(index),
                                                },
                                            ]}
                                        />
                                    </TableCell>
                                    <TableCell>{member.name}</TableCell>
                                    <TableCell>
                                        <TruncatedText
                                            value={member.documentNumber}
                                            width="max-w-32"
                                            className="font-mono text-xs"
                                        />
                                    </TableCell>
                                    <TableCell>{member.role ?? '—'}</TableCell>
                                    <TableCell>
                                        {member.email ?? (
                                            <span className="text-muted-foreground">Sin correo</span>
                                        )}
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </div>

            {collapsibleAdd ? (
                <Collapsible open={addOpen} onOpenChange={setAddOpen}>
                    <CollapsibleTrigger asChild>
                        <Button type="button" variant="outline" className="w-fit">
                            <Plus />
                            Agregar tripulante
                            <ChevronDown
                                className={addOpen ? 'rotate-180 transition-transform' : 'transition-transform'}
                            />
                        </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="pt-3">{addPanel}</CollapsibleContent>
                </Collapsible>
            ) : (
                addPanel
            )}
        </div>
    );
}
