import { Inject, Injectable } from '@nestjs/common';
import {
  isHazardousWasteType,
  DECLARED_KG_SOURCE_LABEL,
  NET_WEIGHT_METHOD_LABEL,
  type DisposalTripExportQuery,
} from '@repo/shared';
import { parseServiceDate } from '../../../tms/fixed-routes/domain/parse-service-date';
import {
  CLIENT_DIRECTORY_PORT,
  type ClientDirectoryPort,
  type DirectoryClient,
} from '../../../tms/domain/ports/client-directory.port';
import {
  SCHEDULED_SERVICE_REPOSITORY,
  type ScheduledServiceRepositoryPort,
} from '../../../tms/fixed-routes/domain/ports/scheduled-service.repository.port';
import { ServiceAddressResolver } from '../../../tms/fixed-routes/application/service-address.resolver';
import type { DisposalTripExportRow } from '../domain/entities/disposal-trip-export-row';
import { formatExportDateParts } from '../domain/export/disposal-trip-export-format';
import {
  DISPOSAL_TRIP_EXPORT_RENDERER_PORT,
  type DisposalTripExportRendererPort,
} from '../domain/ports/disposal-trip-export-renderer.port';
import {
  DISPOSAL_TRIP_REPOSITORY,
  type DisposalTripRepositoryPort,
} from '../domain/ports/disposal-trip.repository.port';

export interface GeneratedDisposalTripExport {
  filename: string;
  buffer: Buffer;
  rowCount: number;
}

function distinctIds(values: (string | null | undefined)[]): string[] {
  return [...new Set(values.filter((value): value is string => !!value))];
}

@Injectable()
export class DisposalTripExportService {
  constructor(
    @Inject(DISPOSAL_TRIP_REPOSITORY)
    private readonly disposalTrips: DisposalTripRepositoryPort,
    @Inject(CLIENT_DIRECTORY_PORT)
    private readonly clientDirectory: ClientDirectoryPort,
    @Inject(DISPOSAL_TRIP_EXPORT_RENDERER_PORT)
    private readonly renderer: DisposalTripExportRendererPort,
    @Inject(SCHEDULED_SERVICE_REPOSITORY)
    private readonly scheduledServices: ScheduledServiceRepositoryPort,
    private readonly addressResolver: ServiceAddressResolver,
  ) {}

  async generate(
    organizationId: string,
    query: DisposalTripExportQuery,
  ): Promise<GeneratedDisposalTripExport> {
    const rows = await this.buildRows(organizationId, query);
    const buffer = await this.renderer.render(rows);
    return {
      filename: `pesaje_${query.from}_${query.to}.xlsx`,
      buffer,
      rowCount: rows.length,
    };
  }

  async buildRows(
    organizationId: string,
    query: DisposalTripExportQuery,
  ): Promise<DisposalTripExportRow[]> {
    const trips = await this.disposalTrips.findFinalizedInRange(
      organizationId,
      parseServiceDate(query.from),
      parseServiceDate(query.to),
    );
    if (trips.length === 0) return [];

    const entries = trips.flatMap((trip) => trip.entries);
    const clientIds = distinctIds(entries.map((entry) => entry.clientId));
    const driverIds = distinctIds(trips.map((trip) => trip.driverId));
    const vehicleIds = distinctIds(trips.map((trip) => trip.vehicleId));
    const treatmentIds = distinctIds(entries.map((entry) => entry.treatmentId));
    const wasteAndOriginIds = distinctIds([
      ...entries.map((entry) => entry.wasteTypeId),
      ...entries.flatMap((entry) => (entry.originId ? [entry.originId] : [])),
    ]);

    const [clients, driverNames, vehicleTypeIds, treatmentNames] =
      await Promise.all([
        clientIds.length > 0
          ? this.clientDirectory.findOrganizationClients(
              organizationId,
              clientIds,
            )
          : Promise.resolve({} as Record<string, DirectoryClient>),
        driverIds.length > 0
          ? this.disposalTrips.findDriverNames(organizationId, driverIds)
          : Promise.resolve({} as Record<string, string>),
        vehicleIds.length > 0
          ? this.disposalTrips.findVehicleTypeIds(organizationId, vehicleIds)
          : Promise.resolve({} as Record<string, string | null>),
        treatmentIds.length > 0
          ? this.disposalTrips.findTreatmentNames(organizationId, treatmentIds)
          : Promise.resolve({} as Record<string, string>),
      ]);

    const parameterIds = distinctIds([
      ...wasteAndOriginIds,
      ...Object.values(vehicleTypeIds),
    ]);
    const parameterNames =
      parameterIds.length > 0
        ? await this.disposalTrips.findParameterNames(
            organizationId,
            parameterIds,
          )
        : ({} as Record<string, string>);

    const scheduledServiceIds = distinctIds(
      entries.map((entry) => entry.scheduledServiceId),
    );
    const [consecutives, wasteTypeFlags, services] = await Promise.all([
      this.disposalTrips.findDischargeConsecutives(
        organizationId,
        scheduledServiceIds,
      ),
      this.disposalTrips.findWasteTypeFlags(
        organizationId,
        distinctIds(entries.map((entry) => entry.wasteTypeId)),
      ),
      this.scheduledServices.findByIds(organizationId, scheduledServiceIds),
    ]);
    const addresses = await this.addressResolver.resolve(
      organizationId,
      services,
    );
    const hazardStream = (wasteTypeId: string): string => {
      const flags = wasteTypeFlags[wasteTypeId];
      if (!isHazardousWasteType(flags)) return '';
      return flags?.codigoRespel?.trim() ?? '';
    };

    return trips.flatMap((trip) => {
      const entry = formatExportDateParts(trip.entryAt);
      const exit = formatExportDateParts(trip.exitAt);
      const vehicleTypeId = vehicleTypeIds[trip.vehicleId];
      const vehicleType = vehicleTypeId
        ? (parameterNames[vehicleTypeId] ?? '')
        : '';
      const driver = trip.driverId ? (driverNames[trip.driverId] ?? '') : '';
      return trip.entries.map((item) => ({
        id_registro: item.id,
        fecha_entrada: entry.date,
        hora_entrada: entry.time,
        fecha_salida: exit.date,
        hora_salida: exit.time,
        placa: trip.plate,
        tipo_vehiculo: vehicleType,
        conductor: driver,
        cliente: item.clientId ? (clients[item.clientId]?.name ?? '') : '',
        generador: item.generatorName,
        direccion: addresses.get(item.scheduledServiceId) ?? '',
        residuo: parameterNames[item.wasteTypeId] ?? '',
        corriente_peligrosidad: hazardStream(item.wasteTypeId),
        origen:
          item.originAddress ??
          (item.originId ? (parameterNames[item.originId] ?? '') : ''),
        Manifiesto: item.manifestNumber ?? '',
        tratamiento: treatmentNames[item.treatmentId] ?? '',
        peso_entrada: trip.entryWeight,
        peso_salida: trip.exitWeight,
        peso_neto: trip.netWeight,
        tara: trip.tareWeight,
        kg_declarados: item.declaredKg,
        fuente_kg_declarados: item.declaredKgSource
          ? DECLARED_KG_SOURCE_LABEL[item.declaredKgSource]
          : '',
        peso_neto_asignado: item.allocatedNetWeight,
        metodo_calculo: trip.netWeightMethod
          ? NET_WEIGHT_METHOD_LABEL[trip.netWeightMethod]
          : '',
        observaciones: trip.observations ?? '',
        consecutivo_manual:
          consecutives[`${item.scheduledServiceId}:${item.wasteTypeId}`] ??
          null,
      }));
    });
  }
}
