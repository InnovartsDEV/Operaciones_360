import type { ReactNode } from 'react';
import type { ParameterType, ParameterTypeAttribute } from '@repo/shared';

export function sortedAttributes(type: ParameterType | undefined): ParameterTypeAttribute[] {
    if (!type) return [];
    return [...type.attributeDefinitions].sort((a, b) => a.displayOrder - b.displayOrder);
}

export function formatDownloadUrl(parameterId: string): string {
    return `${import.meta.env.VITE_API_URL}/api/public/form-templates/${parameterId}/download`;
}

export function formatAttributeValue(attr: ParameterTypeAttribute, value: unknown, parameterId: string): ReactNode {
    switch (attr.type) {
        case 'BOOLEAN':
            return value ? 'Sí' : 'No';
        case 'SELECT': {
            const option = attr.options?.find((o) => o.value === value);
            return option?.label ?? '—';
        }
        case 'FILE':
            return typeof value === 'string' && value ? (
                <a
                    href={formatDownloadUrl(parameterId)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary underline-offset-2 hover:underline"
                >
                    Ver archivo
                </a>
            ) : (
                '—'
            );
        default:
            return value === null || value === undefined || value === '' ? '—' : String(value);
    }
}
