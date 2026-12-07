import { Injectable } from '@nestjs/common';
import { AuthService } from '@thallesp/nestjs-better-auth';
import type { PermissionCheckItem } from '@repo/shared';
import type { Auth } from '../../../../lib/Auth';

@Injectable()
export class PermissionsService {
  constructor(private readonly authService: AuthService<Auth>) {}

  async check(
    headers: HeadersInit,
    item: PermissionCheckItem,
  ): Promise<boolean> {
    try {
      const result = await this.authService.api.hasPermission({
        body: { permissions: { [item.resource]: [item.action] } },
        headers,
      });
      return result?.success === true;
    } catch {
      return false;
    }
  }

  async checkMany(
    headers: HeadersInit,
    items: PermissionCheckItem[],
  ): Promise<Record<string, boolean>> {
    const entries = await Promise.all(
      items.map(
        async (item) =>
          [
            `${item.resource}:${item.action}`,
            await this.check(headers, item),
          ] as const,
      ),
    );
    return Object.fromEntries(entries);
  }
}
