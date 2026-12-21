import { Controller, Get, Param, Res } from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';
import { SkipApiResponse } from '../../../../../common/decorators/skip-api-response.decorator';
import { streamFile } from '../../../../../common/http/stream-file';
import { CollectionEvidenceService } from '../../application/collection-evidence.service';

@RequireActiveOrg()
@Controller('schedule/services')
export class ScheduleEvidenceController {
  constructor(private readonly collectionEvidence: CollectionEvidenceService) {}

  @SkipApiResponse()
  @MemberHasPermission({ permissions: { fixedRoute: ['read'] } })
  @Get(':id/collection/photos/:photoId')
  async collectionPhoto(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('photoId') photoId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { absolutePath, mimeType } = await this.collectionEvidence.getPhoto(
      session.session.activeOrganizationId!,
      id,
      photoId,
    );
    res.set({ 'Content-Type': mimeType, 'Cache-Control': 'private' });
    return streamFile(absolutePath);
  }
}
