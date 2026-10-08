import type { DisposalTripExportRow } from '../entities/disposal-trip-export-row';

export const DISPOSAL_TRIP_EXPORT_RENDERER_PORT = Symbol(
  'DISPOSAL_TRIP_EXPORT_RENDERER_PORT',
);

export interface DisposalTripExportRendererPort {
  render(rows: DisposalTripExportRow[]): Promise<Buffer>;
}
