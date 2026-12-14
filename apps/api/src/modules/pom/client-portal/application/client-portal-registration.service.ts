import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '@thallesp/nestjs-better-auth';
import { APIError } from 'better-auth/api';
import {
  normalizeDocumentNumber,
  parseBranding,
  type ClientPortalRegister,
} from '@repo/shared';
import { isModuleEnabled } from '../../../../lib/organization-modules';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { initialSiesaVerified } from '../../../integrations/siesa/application/siesa-sync-health.service';
import type { Auth } from '../../../../lib/Auth';

@Injectable()
export class ClientPortalRegistrationService {
  private readonly logger = new Logger('App - ClientPortalRegistration');

  constructor(
    private readonly authService: AuthService<Auth>,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private async resolveOrganization(slug?: string) {
    const target =
      slug?.trim() || this.config.get<string>('CLIENT_PORTAL_ORG_SLUG');
    const organization = target
      ? await this.prisma.organization.findUnique({ where: { slug: target } })
      : null;
    const portalEnabled = organization
      ? await isModuleEnabled(this.prisma, organization.id, 'CUSTOMER_PORTAL')
      : false;
    if (!organization || !portalEnabled) {
      if (slug) {
        throw new NotFoundException(
          'Esta empresa no tiene registro de clientes en el portal.',
        );
      }
      throw new ServiceUnavailableException(
        'El registro de clientes no está disponible en este momento.',
      );
    }
    return organization;
  }

  async findRegistrationOrganization(slug: string): Promise<{
    name: string;
    slug: string;
    logoUrl: string | null;
  }> {
    const organization = await this.resolveOrganization(slug);
    return {
      name: organization.name,
      slug: organization.slug,
      logoUrl: parseBranding(organization.metadata).logoUrl,
    };
  }

  async register(
    dto: ClientPortalRegister,
    slug?: string,
  ): Promise<{ email: string }> {
    const organization = await this.resolveOrganization(slug);
    const document = dto.documentNumber.trim();
    const documentNumber = normalizeDocumentNumber(document);
    if (!documentNumber) {
      throw new BadRequestException('Número de identificación inválido.');
    }

    const existingClient = await this.prisma.client.findFirst({
      where: {
        organizationId: organization.id,
        OR: [
          { document },
          { document: documentNumber },
          { documentNumber, deletedAt: null },
          { code: documentNumber },
        ],
      },
      select: { id: true },
    });
    if (existingClient) {
      throw new ConflictException(
        'Ya existe un cliente con este documento. Solicita la invitación al portal a tu asesor comercial.',
      );
    }

    const email = dto.email.toLowerCase();
    const existingUser = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existingUser) {
      throw new ConflictException('Ya existe una cuenta con este correo.');
    }
    const clientWithEmail = await this.prisma.client.findFirst({
      where: {
        organizationId: organization.id,
        email: { equals: email, mode: 'insensitive' },
        deletedAt: null,
      },
      select: { id: true },
    });
    if (clientWithEmail) {
      throw new ConflictException(
        'Ya existe un cliente con este correo. Solicita la invitación al portal a tu asesor comercial.',
      );
    }

    const webUrl =
      this.config.get<string>('WEB_URL') ?? 'http://localhost:5173';
    const { user } = await this.authService.api
      .signUpEmail({
        body: {
          name: dto.contact?.trim() || dto.name,
          email,
          password: dto.password,
          callbackURL: `${webUrl}/portal`,
        },
      })
      .catch((error: unknown) => {
        if (error instanceof APIError) {
          throw new BadRequestException(error.message);
        }
        throw error;
      });

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: user.id },
          data: { role: 'client' },
        });
        const client = await tx.client.create({
          data: {
            organizationId: organization.id,
            code: documentNumber,
            name: dto.name,
            document,
            documentNumber,
            email,
            phone: dto.phone,
            address: dto.address,
            contact: dto.contact?.trim() ?? '',
            isActive: true,
            siesaVerified: await initialSiesaVerified(tx, organization.id),
          },
        });
        await tx.clientPortalAccount.create({
          data: {
            organizationId: organization.id,
            clientId: client.id,
            userId: user.id,
          },
        });
      });
    } catch (error) {
      this.logger.error(
        `Client self-registration failed for ${email}: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
      await this.prisma.user
        .delete({ where: { id: user.id } })
        .catch(() => undefined);
      throw error;
    }

    return { email };
  }
}
