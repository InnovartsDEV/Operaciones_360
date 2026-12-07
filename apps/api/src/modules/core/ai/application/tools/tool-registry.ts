import { Injectable } from '@nestjs/common';
import type {
  AiTool,
  AiToolCollection,
  AiToolContext,
} from '../../domain/models/chat.types';
import { CompanyTools } from './company-tools';
import { ZoneTools } from './zone-tools';
import { ScaleTools } from './scale-tools';
import { DisposalSiteTools } from './disposal-site-tools';
import { VehicleTools } from './vehicle-tools';
import { FixedRouteTools } from './fixed-route-tools';
import { ClientTools } from './client-tools';
import { TariffTools } from './tariff-tools';
import { TreatmentTools } from './treatment-tools';
import { WasteRequestTools } from './waste-request-tools';

@Injectable()
export class ToolRegistry {
  private readonly byName = new Map<string, AiTool>();
  private readonly tools: AiTool[] = [];

  constructor(
    companyTools: CompanyTools,
    zoneTools: ZoneTools,
    scaleTools: ScaleTools,
    disposalSiteTools: DisposalSiteTools,
    vehicleTools: VehicleTools,
    fixedRouteTools: FixedRouteTools,
    clientTools: ClientTools,
    tariffTools: TariffTools,
    treatmentTools: TreatmentTools,
    wasteRequestTools: WasteRequestTools,
  ) {
    const collections: AiToolCollection[] = [
      companyTools,
      zoneTools,
      scaleTools,
      disposalSiteTools,
      vehicleTools,
      fixedRouteTools,
      clientTools,
      tariffTools,
      treatmentTools,
      wasteRequestTools,
    ];

    for (const collection of collections) {
      for (const tool of collection.all()) {
        if (this.byName.has(tool.name)) {
          throw new Error(`Herramienta de IA duplicada: ${tool.name}`);
        }
        this.byName.set(tool.name, tool);
        this.tools.push(tool);
      }
    }
  }

  all(): AiTool[] {
    return this.tools;
  }

  async execute(
    name: string,
    args: Record<string, unknown>,
    ctx: AiToolContext,
  ): Promise<unknown> {
    const tool = this.byName.get(name);
    if (!tool) {
      return { error: `Herramienta desconocida: ${name}` };
    }
    return tool.execute(args, ctx);
  }
}
