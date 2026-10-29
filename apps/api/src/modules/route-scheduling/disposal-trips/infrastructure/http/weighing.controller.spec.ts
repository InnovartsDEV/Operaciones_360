import { StreamableFile } from '@nestjs/common';
import { disposalTripExportQuerySchema } from '@repo/shared';
import { WeighingController } from './weighing.controller';

jest.mock('@thallesp/nestjs-better-auth', () => {
  const noopDecorator = () => () => undefined;
  return {
    MemberHasPermission: noopDecorator,
    RequireActiveOrg: noopDecorator,
    Session: noopDecorator,
  };
});

describe('WeighingController export', () => {
  const session = { session: { activeOrganizationId: 'org-1' } } as never;

  function makeController() {
    const exportService = {
      generate: jest.fn().mockResolvedValue({
        filename: 'pesaje_2026-08-24_2026-08-25.xlsx',
        buffer: Buffer.from('xlsx-bytes'),
        rowCount: 3,
      }),
    };
    const controller = new WeighingController(
      {} as never,
      {} as never,
      {} as never,
      exportService as never,
      {} as never,
    );
    return { controller, exportService };
  }

  it('returns the file as an attachment without caching', async () => {
    const { controller, exportService } = makeController();
    const res = { set: jest.fn() };
    const query = { from: '2026-08-24', to: '2026-08-25' };

    const result = await controller.export(session, query, res as never);

    expect(exportService.generate).toHaveBeenCalledWith('org-1', query);
    expect(result).toBeInstanceOf(StreamableFile);
    const headers = res.set.mock.calls[0][0];
    expect(headers['Content-Type']).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(headers['Content-Disposition']).toContain('attachment');
    expect(headers['Content-Disposition']).toContain(
      'pesaje_2026-08-24_2026-08-25.xlsx',
    );
    expect(headers['Cache-Control']).toBe('no-store');
    expect(headers['X-Export-Rows']).toBe('3');
  });

  it('declares trips/export before the parameterised trip routes', () => {
    const names = Object.getOwnPropertyNames(WeighingController.prototype);
    const paths = names
      .filter((name) => name !== 'constructor')
      .map((name) => ({
        name,
        path: Reflect.getMetadata(
          'path',
          (WeighingController.prototype as never)[name],
        ),
      }));
    const order = paths.map((entry) => entry.path);

    expect(order.indexOf('trips/export')).toBeGreaterThanOrEqual(0);
    expect(order.indexOf('trips/export')).toBeLessThan(
      order.indexOf('trips/:id/detail'),
    );
  });

  it('rejects a missing or inverted range at the schema level', () => {
    expect(disposalTripExportQuerySchema.safeParse({}).success).toBe(false);
    expect(
      disposalTripExportQuerySchema.safeParse({
        from: '2026-08-25',
        to: '2026-08-24',
      }).success,
    ).toBe(false);
  });
});
