import { useQuery } from '@tanstack/react-query';
import type { Generator } from '@repo/shared';
import { apiClient } from '@/lib/api-client';
import { STALE } from '@/lib/query-config';

export type GeneratorDocumentType = { id: string; code: string; name: string };

export const generatorKeys = {
    all: ['generators'] as const,
    list: (basePath: string) => ['generators', basePath, 'list'] as const,
    documentTypes: (basePath: string) => ['generators', basePath, 'document-types'] as const,
};

export function useGenerators(basePath: string | null) {
    return useQuery({
        queryKey: generatorKeys.list(basePath ?? ''),
        queryFn: () => apiClient.get<Generator[]>(basePath!),
        enabled: !!basePath,
    });
}

export function useGeneratorDocumentTypes(basePath: string | null) {
    return useQuery({
        queryKey: generatorKeys.documentTypes(basePath ?? ''),
        queryFn: () => apiClient.get<GeneratorDocumentType[]>(`${basePath}/document-types`),
        staleTime: STALE.reference,
        enabled: !!basePath,
    });
}

export function formatGeneratorList(
    generators: readonly Pick<Generator, 'name' | 'documentTypeName' | 'documentNumber'>[],
): string {
    if (generators.length === 0) return '—';
    return generators.map((generator) => `${generator.name} (${generatorDocumentLabel(generator)})`).join(', ');
}

export function generatorDocumentLabel(generator: Pick<Generator, 'documentTypeName' | 'documentNumber'>): string {
    return generator.documentTypeName
        ? `${generator.documentTypeName} ${generator.documentNumber}`
        : generator.documentNumber;
}
