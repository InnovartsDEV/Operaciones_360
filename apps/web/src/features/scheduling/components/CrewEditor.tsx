import type { CrewMemberDraft } from '@repo/shared';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export function CrewEditor({
    crew,
    onChange,
}: {
    crew: CrewMemberDraft[];
    onChange: (crew: CrewMemberDraft[]) => void;
}) {
    function removeMember(index: number) {
        onChange(crew.filter((_, i) => i !== index));
    }

    return (
        <div className="grid gap-2">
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
        </div>
    );
}
