import { Injectable, NotFoundException } from '@nestjs/common';
import {
  type OrganizationBranding,
  type OrganizationBrandingInput,
  type OrganizationBrandingRow,
  parseBranding,
  serializeBranding,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';

@Injectable()
export class OrganizationBrandingService {
  constructor(private readonly prisma: PrismaService) {}

  async find(organizationId: string): Promise<OrganizationBrandingRow> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { logo: true, metadata: true },
    });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }
    const branding = parseBranding(organization.metadata);
    return { ...branding, logoUrl: organization.logo ?? branding.logoUrl };
  }

  async update(
    organizationId: string,
    input: OrganizationBrandingInput,
  ): Promise<OrganizationBrandingRow> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { metadata: true },
    });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    const merged: OrganizationBranding = {
      logoUrl: input.logoUrl ?? null,
      primaryColor: input.primaryColor ?? '',
      secondaryColor: input.secondaryColor ?? '',
    };

    const nextMetadata = serializeBranding(organization.metadata, {
      logoUrl: input.logoUrl === undefined ? undefined : merged.logoUrl,
      primaryColor: input.primaryColor,
      secondaryColor: input.secondaryColor,
    });

    const updated = await this.prisma.organization.update({
      where: { id: organizationId },
      data: {
        logo: input.logoUrl === undefined ? undefined : (input.logoUrl ?? null),
        metadata: nextMetadata,
      },
      select: { logo: true, metadata: true },
    });

    const branding = parseBranding(updated.metadata);
    return { ...branding, logoUrl: updated.logo ?? branding.logoUrl };
  }
}
