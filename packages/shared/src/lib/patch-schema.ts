import { z } from 'zod';

type WithoutDefault<T> = T extends z.ZodDefault<infer Inner> ? Inner : T;

export type PatchShape<Shape extends z.ZodRawShape> = {
    [K in keyof Shape]: z.ZodOptional<WithoutDefault<Shape[K]>>;
};

export function patchSchemaOf<Shape extends z.ZodRawShape>(
    schema: z.ZodObject<Shape>,
): z.ZodObject<PatchShape<Shape>> {
    const shape = Object.fromEntries(
        Object.entries(schema.shape).map(([key, field]) => [
            key,
            z.optional(
                (field instanceof z.ZodDefault ? field.unwrap() : field) as z.ZodType,
            ),
        ]),
    );
    return z.object(shape) as unknown as z.ZodObject<PatchShape<Shape>>;
}
