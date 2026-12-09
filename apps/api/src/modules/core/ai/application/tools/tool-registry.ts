import { Injectable } from '@nestjs/common';
import type {
  AiTool,
  AiToolCollection,
  AiToolContext,
} from '../../domain/models/chat.types';
import { CompanyTools } from './company-tools';
import { ZoneTools } from './zone-tools';
import { ScaleTools } from './scale-tools';
import { VehicleTools } from './vehicle-tools';
import { FixedRouteTools } from './fixed-route-tools';
import { ClientTools } from './client-tools';
import { TariffTools } from './tariff-tools';
import { WasteRequestTools } from './waste-request-tools';
import { AI_TOOL_POSITION, AiToolRegistrar } from './ai-tool-registrar';

@Injectable()
export class ToolRegistry {
  private byName: Map<string, AiTool> | null = null;
  private tools: AiTool[] = [];

  constructor(
    private readonly registrar: AiToolRegistrar,
    companyTools: CompanyTools,
    zoneTools: ZoneTools,
    scaleTools: ScaleTools,
    vehicleTools: VehicleTools,
    fixedRouteTools: FixedRouteTools,
    clientTools: ClientTools,
    tariffTools: TariffTools,
    wasteRequestTools: WasteRequestTools,
  ) {
    const builtIn: [number, AiToolCollection][] = [
      [AI_TOOL_POSITION.company, companyTools],
      [AI_TOOL_POSITION.zone, zoneTools],
      [AI_TOOL_POSITION.scale, scaleTools],
      [AI_TOOL_POSITION.vehicle, vehicleTools],
      [AI_TOOL_POSITION.fixedRoute, fixedRouteTools],
      [AI_TOOL_POSITION.client, clientTools],
      [AI_TOOL_POSITION.tariff, tariffTools],
      [AI_TOOL_POSITION.wasteRequest, wasteRequestTools],
    ];
    for (const [position, collection] of builtIn) {
      registrar.register(position, collection);
    }
  }

  private index(): Map<string, AiTool> {
    if (this.byName) return this.byName;
    const byName = new Map<string, AiTool>();
    const tools: AiTool[] = [];
    for (const collection of this.registrar.collections()) {
      for (const tool of collection.all()) {
        if (byName.has(tool.name)) {
          throw new Error(`Herramienta de IA duplicada: ${tool.name}`);
        }
        byName.set(tool.name, tool);
        tools.push(tool);
      }
    }
    this.byName = byName;
    this.tools = tools;
    return byName;
  }

  all(): AiTool[] {
    this.index();
    return this.tools;
  }

  async execute(
    name: string,
    args: Record<string, unknown>,
    ctx: AiToolContext,
  ): Promise<unknown> {
    const tool = this.index().get(name);
    if (!tool) {
      return { error: `Herramienta desconocida: ${name}` };
    }
    return tool.execute(args, ctx);
  }
}
