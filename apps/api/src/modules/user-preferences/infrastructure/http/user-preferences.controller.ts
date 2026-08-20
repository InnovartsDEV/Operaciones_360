import { Body, Controller, Get, Put } from '@nestjs/common';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { UserPreferencesService } from '../../application/user-preferences.service';
import { UpdateUserPreferencesDto } from './dto/update-user-preferences.dto';

@Controller('me/preferences')
export class UserPreferencesController {
  constructor(
    private readonly userPreferencesService: UserPreferencesService,
  ) {}

  @Get()
  find(@Session() session: UserSession) {
    return this.userPreferencesService.find(session.user.id);
  }

  @Put()
  update(
    @Session() session: UserSession,
    @Body() dto: UpdateUserPreferencesDto,
  ) {
    return this.userPreferencesService.update(session.user.id, dto);
  }
}
