import { Download } from 'lucide-react';
import type { Parameter } from '@repo/shared';
import { formatDownloadUrl } from '../../../../../lib/parameter-attributes';

export function FormTemplatesPanel({ templates }: { templates: Parameter[] }) {
    const withUrl = templates.filter((p) => typeof p.attributes?.url === 'string' && p.attributes.url);

    if (withUrl.length === 0) return null;

    return (
        <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
            <p className="text-sm font-medium text-foreground">Descarga de formatos</p>
            <ul className="flex flex-col gap-1.5">
                {withUrl.map((template) => (
                    <li key={template.id}>
                        <a
                            href={formatDownloadUrl(template.id)}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-2 text-sm text-primary underline-offset-2 hover:underline"
                        >
                            <Download className="size-3.5 shrink-0" />
                            {template.name}
                        </a>
                    </li>
                ))}
            </ul>
        </div>
    );
}
