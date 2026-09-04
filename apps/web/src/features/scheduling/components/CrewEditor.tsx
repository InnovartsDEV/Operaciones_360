import { useState } from 'react';
import type { CrewMemberDraft } from '@repo/shared';
import { Plus, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useDriverCrewMembers, useDrivers } from '../api/hooks';
import { mergeCrew } from '../lib/crew';

export function CrewEditor({
    crew,
    onChange,
}: {
    crew: CrewMemberDraft[];
    onChange: (crew: CrewMemberDraft[]) => void;
}) {
    const [manual, setManual] = useState({ name: '', documentNumber: '', role: '' });
    const [catalogSearch, setCatalogSearch] = useState('');

    const { data: catalog } = useDriverCrewMembers();
    const { data: drivers } = useDrivers();
    const driverNameById = new Map((drivers ?? []).map((d) => [d.id, d.name]));

    const filteredCatalog = (catalog ?? []).filter((member) => {
        const term = catalogSearch.trim().toLowerCase();
        if (!term) return true;
        return member.name.toLowerCase().includes(term) || member.documentNumber.includes(term);
    });

    function removeMember(index: number) {
        onChange(crew.filter((_, i) => i !== index));
    }

    function addManual() {
        if (!manual.name.trim() || !manual.documentNumber.trim()) return;
        onChange(
            mergeCrew(crew, [
                {
                    name: manual.name.trim(),
                    documentNumber: manual.documentNumber.trim(),
                    role: manual.role.trim() || null,
                },
            ]),
        );
        setManual({ name: '', documentNumber: '', role: '' });
    }

    function toggleCatalogMember(member: { name: string; documentNumber: string; role: string | null }) {
        const alreadyIn = crew.some((m) => m.documentNumber === member.documentNumber);
        if (alreadyIn) {
            onChange(crew.filter((m) => m.documentNumber !== member.documentNumber));
        } else {
            onChange(mergeCrew(crew, [member]));
        }
    }

    return (
        <div className="grid gap-3">
            <Label>Tripulación ({crew.length})</Label>
            <div className="rounded-lg border border-border">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Nombre</TableHead>
                            <TableHead>Cédula</TableHead>
                            <TableHead>Rol</TableHead>
                            <TableHead className="text-right">Acciones</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {crew.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={4} className="text-center text-sm text-muted-foreground">
                                    No hay tripulación registrada.
                                </TableCell>
                            </TableRow>
                        ) : (
                            crew.map((member, index) => (
                                <TableRow key={index}>
                                    <TableCell>{member.name}</TableCell>
                                    <TableCell>{member.documentNumber}</TableCell>
                                    <TableCell>{member.role ?? '—'}</TableCell>
                                    <TableCell className="text-right">
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon-sm"
                                            className="text-destructive hover:text-destructive"
                                            onClick={() => removeMember(index)}
                                        >
                                            <X />
                                            <span className="sr-only">Quitar de la tripulación</span>
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </div>

            <div className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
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
                        value={manual.documentNumber}
                        onChange={(e) => setManual({ ...manual, documentNumber: e.target.value })}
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
                <Button
                    type="button"
                    variant="outline"
                    disabled={!manual.name.trim() || !manual.documentNumber.trim()}
                    onClick={addManual}
                >
                    <Plus />
                    Agregar
                </Button>
            </div>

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
}
