import { EmptyState } from '@/components/empty-state';
import {
    DndContext,
    closestCenter,
    PointerSensor,
    useSensor,
    useSensors,
    type DragEndEvent,
} from '@dnd-kit/core';
import {
    SortableContext,
    verticalListSortingStrategy,
    useSortable,
    arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Pencil, Trash2 } from 'lucide-react';
import type { FormField } from '@repo/shared';
import { Button } from '../../../../../components/ui/button';
import { Badge } from '../../../../../components/ui/badge';
import { FIELD_TYPE_META } from './field-type-meta';

function FieldCard({
    field,
    onEdit,
    onDelete,
    disabled,
}: {
    field: FormField;
    onEdit: () => void;
    onDelete: () => void;
    disabled?: boolean;
}) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id: field.id,
        disabled,
    });

    return (
        <div
            ref={setNodeRef}
            style={{ transform: CSS.Transform.toString(transform), transition }}
            className={`flex items-center gap-3 rounded-lg border border-border bg-card p-3 ${isDragging ? 'opacity-50' : ''}`}
        >
            <button
                type="button"
                className="cursor-grab touch-none text-muted-foreground disabled:cursor-not-allowed disabled:opacity-40"
                disabled={disabled}
                {...attributes}
                {...listeners}
            >
                <GripVertical className="size-4" />
            </button>
            <div className="flex flex-1 flex-col gap-1">
                <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-foreground">{field.label}</span>
                    {field.required && (
                        <Badge variant="outline" className="text-[10px]">
                            Obligatorio
                        </Badge>
                    )}
                </div>
                <span className="text-xs text-muted-foreground">{FIELD_TYPE_META[field.type].label}</span>
            </div>
            <Button type="button" variant="ghost" size="icon-sm" onClick={onEdit} disabled={disabled}>
                <Pencil />
                <span className="sr-only">Editar</span>
            </Button>
            <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="text-destructive hover:text-destructive"
                onClick={onDelete}
                disabled={disabled}
            >
                <Trash2 />
                <span className="sr-only">Eliminar</span>
            </Button>
        </div>
    );
}

export function FieldList({
    fields,
    onReorder,
    onEdit,
    onDelete,
    disabled,
}: {
    fields: FormField[];
    onReorder: (fieldIds: string[]) => void;
    onEdit: (field: FormField) => void;
    onDelete: (field: FormField) => void;
    disabled?: boolean;
}) {
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
    const sorted = [...fields].sort((a, b) => a.order - b.order);

    function handleDragEnd(event: DragEndEvent) {
        const { active, over } = event;
        if (!over || active.id === over.id) return;
        const oldIndex = sorted.findIndex((f) => f.id === active.id);
        const newIndex = sorted.findIndex((f) => f.id === over.id);
        onReorder(arrayMove(sorted, oldIndex, newIndex).map((f) => f.id));
    }

    if (sorted.length === 0) {
        return (
            <EmptyState
                title="Todavía no hay campos"
                description="Agrega el primero para empezar a construir el formulario."
            />
        );
    }

    return (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={sorted.map((f) => f.id)} strategy={verticalListSortingStrategy}>
                <div className="flex flex-col gap-2">
                    {sorted.map((field) => (
                        <FieldCard
                            key={field.id}
                            field={field}
                            onEdit={() => onEdit(field)}
                            onDelete={() => onDelete(field)}
                            disabled={disabled}
                        />
                    ))}
                </div>
            </SortableContext>
        </DndContext>
    );
}
