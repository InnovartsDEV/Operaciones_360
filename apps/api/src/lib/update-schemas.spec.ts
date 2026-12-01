import * as shared from '@repo/shared';

type Parser = {
  safeParse: (value: unknown) => { success: boolean; data?: unknown };
};

const updateSchemas = Object.entries(shared as Record<string, unknown>).filter(
  (entry): entry is [string, Parser] =>
    /^update.*Schema$/.test(entry[0]) &&
    typeof (entry[1] as Partial<Parser> | null)?.safeParse === 'function',
);

describe('shared update schemas', () => {
  it('finds the update schemas', () => {
    expect(updateSchemas.length).toBeGreaterThan(20);
  });

  it.each<[string, Parser]>(updateSchemas)(
    '%s does not fill fields that were not sent',
    (_name, schema) => {
      const result = schema.safeParse({});
      if (result.success) expect(result.data).toEqual({});
    },
  );

  it('keeps the fixed route crew, parameter attributes and client data when they are not sent', () => {
    expect(shared.updateFixedRouteSchema.parse({ name: 'Ruta' })).toEqual({
      name: 'Ruta',
    });
    expect(shared.updateParameterTypeSchema.parse({ name: 'Tipo' })).toEqual({
      name: 'Tipo',
    });
    expect(shared.updateParameterSchema.parse({ name: 'Documento' })).toEqual({
      name: 'Documento',
    });
    expect(shared.updateClientSchema.parse({ name: 'Cliente' })).toEqual({
      name: 'Cliente',
    });
  });
});
