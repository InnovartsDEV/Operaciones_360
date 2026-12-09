import { Injectable } from '@nestjs/common';
import type { AiToolCollection } from '../../domain/models/chat.types';

export const AI_TOOL_POSITION = {
  company: 0,
  zone: 1,
  scale: 2,
  disposalSite: 3,
  vehicle: 4,
  fixedRoute: 5,
  client: 6,
  tariff: 7,
  treatment: 8,
  wasteRequest: 9,
} as const;

type Entry = { position: number; collection: AiToolCollection };

@Injectable()
export class AiToolRegistrar {
  private readonly entries: Entry[] = [];

  register(position: number, collection: AiToolCollection): void {
    this.entries.push({ position, collection });
  }

  collections(): AiToolCollection[] {
    return [...this.entries]
      .sort((a, b) => a.position - b.position)
      .map((entry) => entry.collection);
  }
}
