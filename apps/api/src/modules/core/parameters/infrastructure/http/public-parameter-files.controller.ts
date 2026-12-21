import { Controller, Get, Param, Res } from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import type { Response } from 'express';
import { CrossOrganization } from '../../../../../common/organization-scope/cross-organization.decorator';
import { SkipApiResponse } from '../../../../../common/decorators/skip-api-response.decorator';
import { contentDisposition } from '../../../../../common/http/content-disposition';
import { PublicParameterFilesService } from '../../application/public-parameter-files.service';
import { streamFile } from '../../../../../common/http/stream-file';

@AllowAnonymous()
@CrossOrganization()
@Controller('public/form-templates')
export class PublicParameterFilesController {
  constructor(
    private readonly publicParameterFilesService: PublicParameterFilesService,
  ) {}

  @SkipApiResponse()
  @Get(':parameterId/download')
  async download(
    @Param('parameterId') parameterId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { absolutePath, filename, mimeType } =
      await this.publicParameterFilesService.resolveDownload(parameterId);
    res.set({
      'Content-Type': mimeType,
      'Content-Disposition': contentDisposition('inline', filename),
    });
    return streamFile(absolutePath);
  }
}
