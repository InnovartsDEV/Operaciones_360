import type { AuthService } from '@thallesp/nestjs-better-auth';
import { permissionCheckSchema } from '@repo/shared';
import type { Auth } from '../../../../lib/Auth';
import { PermissionsService } from './permissions.service';

jest.mock('@thallesp/nestjs-better-auth', () => ({ AuthService: class {} }));

function crearServicio(hasPermission: jest.Mock) {
  const authService = {
    api: { hasPermission },
  } as unknown as AuthService<Auth>;
  return new PermissionsService(authService);
}

describe('PermissionsService', () => {
  const headers = { cookie: 'better-auth.session_token=abc' };

  it('consulta hasPermission con el recurso y la acción', async () => {
    const hasPermission = jest.fn().mockResolvedValue({ success: true });

    const allowed = await crearServicio(hasPermission).check(headers, {
      resource: 'plantillas',
      action: 'read',
    });

    expect(allowed).toBe(true);
    expect(hasPermission).toHaveBeenCalledWith({
      body: { permissions: { plantillas: ['read'] } },
      headers,
    });
  });

  it('devuelve false si el rol no tiene el permiso', async () => {
    const hasPermission = jest.fn().mockResolvedValue({ success: false });

    await expect(
      crearServicio(hasPermission).check(headers, {
        resource: 'plantillas',
        action: 'publish',
      }),
    ).resolves.toBe(false);
  });

  it('devuelve false si hasPermission lanza error', async () => {
    const hasPermission = jest.fn().mockRejectedValue(new Error('sin sesión'));

    await expect(
      crearServicio(hasPermission).check(headers, {
        resource: 'plantillas',
        action: 'read',
      }),
    ).resolves.toBe(false);
  });

  it('checkMany devuelve un mapa recurso:acción → boolean', async () => {
    const hasPermission = jest
      .fn()
      .mockImplementation(({ body }: { body: { permissions: object } }) =>
        Promise.resolve({
          success: 'plantillas' in body.permissions,
        }),
      );

    const result = await crearServicio(hasPermission).checkMany(headers, [
      { resource: 'plantillas', action: 'read' },
      { resource: 'cargos', action: 'create' },
    ]);

    expect(result).toEqual({ 'plantillas:read': true, 'cargos:create': false });
  });
});

describe('permissionCheckSchema', () => {
  it('acepta permisos del catálogo', () => {
    const parsed = permissionCheckSchema.safeParse({
      checks: [
        { resource: 'plantillas', action: 'publish' },
        { resource: 'categorias', action: 'associateTemplates' },
      ],
    });
    expect(parsed.success).toBe(true);
  });

  it('rechaza un recurso o una acción desconocidos', () => {
    expect(
      permissionCheckSchema.safeParse({
        checks: [{ resource: 'inexistente', action: 'read' }],
      }).success,
    ).toBe(false);
    expect(
      permissionCheckSchema.safeParse({
        checks: [{ resource: 'plantillas', action: 'explotar' }],
      }).success,
    ).toBe(false);
  });

  it('rechaza una lista vacía o de más de 100 elementos', () => {
    expect(permissionCheckSchema.safeParse({ checks: [] }).success).toBe(false);
    const demasiados = Array.from({ length: 101 }, () => ({
      resource: 'plantillas',
      action: 'read',
    }));
    expect(
      permissionCheckSchema.safeParse({ checks: demasiados }).success,
    ).toBe(false);
  });
});
