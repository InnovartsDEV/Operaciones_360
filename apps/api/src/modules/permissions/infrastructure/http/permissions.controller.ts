import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { RequireActiveOrg } from '@thallesp/nestjs-better-auth';
import type { Request } from 'express';
import { PermissionsService } from '../../application/permissions.service';
import {
  PermissionCheckDto,
  PermissionCheckQueryDto,
} from './dto/permission-check.dto';

@RequireActiveOrg()
@Controller('permissions')
export class PermissionsController {
  constructor(private readonly permissionsService: PermissionsService) {}

  @Get('check')
  async check(@Req() req: Request, @Query() query: PermissionCheckQueryDto) {
    const allowed = await this.permissionsService.check(
      req.headers as HeadersInit,
      query,
    );
    return { allowed };
  }

  @Post('check')
  checkMany(@Req() req: Request, @Body() dto: PermissionCheckDto) {
    return this.permissionsService.checkMany(
      req.headers as HeadersInit,
      dto.checks,
    );
  }
}
