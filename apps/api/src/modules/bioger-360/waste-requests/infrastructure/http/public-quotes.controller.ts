import { createReadStream } from 'fs';
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ThrottlerGuard, Throttle } from '@nestjs/throttler';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import type { Request, Response } from 'express';
import { SkipApiResponse } from '../../../../../common/decorators/skip-api-response.decorator';
import { contentDisposition } from '../../../../../common/http/content-disposition';
import type { AuditContext } from '../../../../../common/middleware/request-context.types';
import { PublicQuotesService } from '../../application/public-quotes.service';
import { PublicQuoteRespondDto } from './dto/public-quote-respond.dto';
import { PublicQuoteVerifyEmailDto } from './dto/public-quote-verify-email.dto';

type RequestWithAuditContext = Request & { auditContext?: AuditContext };

@AllowAnonymous()
@UseGuards(ThrottlerGuard)
@Throttle({ default: { limit: 20, ttl: 60000 } })
@Controller('public/quotes/:token')
export class PublicQuotesController {
  constructor(private readonly quotesService: PublicQuotesService) {}

  @Get()
  view(@Param('token') token: string, @Req() req: RequestWithAuditContext) {
    return this.quotesService.view(token, req.auditContext);
  }

  @SkipApiResponse()
  @Get('documents/:documentId')
  async downloadDocument(
    @Param('token') token: string,
    @Param('documentId') documentId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { document, absolutePath } =
      await this.quotesService.downloadDocument(token, documentId);
    res.set({
      'Content-Type': document.mimeType,
      'Content-Disposition': contentDisposition(
        'inline',
        document.originalName,
      ),
    });
    return new StreamableFile(createReadStream(absolutePath));
  }

  @Post('verify-email')
  verifyEmail(
    @Param('token') token: string,
    @Body() dto: PublicQuoteVerifyEmailDto,
  ) {
    return this.quotesService.verifyEmail(token, dto.confirmedEmail);
  }

  @Post('respond')
  respond(
    @Param('token') token: string,
    @Body() dto: PublicQuoteRespondDto,
    @Req() req: RequestWithAuditContext,
  ) {
    return this.quotesService.respond(token, dto, req.auditContext);
  }

  @Post('documents')
  @UseInterceptors(FileInterceptor('file'))
  uploadDocument(
    @Param('token') token: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('documentKind') documentKind?: string,
  ) {
    return this.quotesService.uploadDocument(token, documentKind, file);
  }
}
