import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { findLegacyRoute } from './legacy-routes';

const LOG_INTERVAL_MS = 10 * 60 * 1000;

type LegacyRouteUsage = { count: number; loggedAt: number };

@Injectable()
export class LegacyRouteMiddleware implements NestMiddleware {
  private readonly logger = new Logger('LegacyRoute');
  private readonly usage = new Map<string, LegacyRouteUsage>();

  use(req: Request, _res: Response, next: NextFunction) {
    const rename = findLegacyRoute(req.originalUrl);
    if (rename) this.record(req.method, rename.legacy, rename.current);
    next();
  }

  private record(method: string, legacy: string, current: string) {
    const key = `${method} ${legacy}`;
    const now = Date.now();
    const usage = this.usage.get(key) ?? { count: 0, loggedAt: 0 };
    usage.count += 1;
    if (now - usage.loggedAt >= LOG_INTERVAL_MS) {
      this.logger.warn(
        `${method} /api/${legacy} → /api/${current} (${usage.count} uso(s) desde el último aviso)`,
      );
      usage.count = 0;
      usage.loggedAt = now;
    }
    this.usage.set(key, usage);
  }
}
