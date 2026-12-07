import { ForbiddenException, Injectable } from '@nestjs/common';
import { AuthService } from '@thallesp/nestjs-better-auth';
import type { Auth } from '../../../../../lib/Auth';

export type PermissionCheck = Record<string, string[]>;

@Injectable()
export class PermissionGate {
  constructor(private readonly authService: AuthService<Auth>) {}

  async require(
    headers: HeadersInit,
    permissions: PermissionCheck,
  ): Promise<void> {
    const result = await this.authService.api.hasPermission({
      body: { permissions },
      headers,
    });

    if (!result?.success) {
      throw new ForbiddenException(
        'No tienes permiso para consultar esa información.',
      );
    }
  }
}
