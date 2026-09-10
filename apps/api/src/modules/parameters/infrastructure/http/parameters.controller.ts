import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../audit/infrastructure/http/audited.decorator';
import { ParametersService } from '../../application/parameters.service';
import { ParameterAttributeFilesService } from '../../application/parameter-attribute-files.service';
import { CreateParameterDto } from './dto/create-parameter.dto';
import { UpdateParameterDto } from './dto/update-parameter.dto';
import { SetParameterActiveDto } from './dto/set-parameter-active.dto';

@RequireActiveOrg()
@Controller('parameters')
export class ParametersController {
  constructor(
    private readonly parametersService: ParametersService,
    private readonly parameterAttributeFilesService: ParameterAttributeFilesService,
  ) {}

  @Audited('Parameter')
  @MemberHasPermission({ permissions: { parameter: ['create'] } })
  @Post()
  create(@Session() session: UserSession, @Body() dto: CreateParameterDto) {
    return this.parametersService.create(
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @MemberHasPermission({ permissions: { parameter: ['create'] } })
  @Post('attribute-files')
  @UseInterceptors(FileInterceptor('file'))
  uploadAttributeFile(@UploadedFile() file: Express.Multer.File | undefined) {
    return this.parameterAttributeFilesService.upload(file);
  }

  @Get()
  findAll(
    @Session() session: UserSession,
    @Query('parameterTypeId') parameterTypeId?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const organizationId = session.session.activeOrganizationId!;
    if (limit !== undefined || offset !== undefined) {
      if (!parameterTypeId) {
        throw new BadRequestException(
          'parameterTypeId is required when paginating.',
        );
      }
      return this.parametersService.findAllPaginated(
        organizationId,
        parameterTypeId,
        limit ? Number(limit) : undefined,
        offset ? Number(offset) : undefined,
      );
    }
    return this.parametersService.findAll(organizationId, parameterTypeId);
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.parametersService.findOne(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('Parameter')
  @MemberHasPermission({ permissions: { parameter: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateParameterDto,
  ) {
    return this.parametersService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('Parameter')
  @MemberHasPermission({ permissions: { parameter: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.parametersService.remove(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('Parameter')
  @MemberHasPermission({ permissions: { parameter: ['toggleActive'] } })
  @Patch(':id/active')
  setActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetParameterActiveDto,
  ) {
    return this.parametersService.setActive(
      id,
      session.session.activeOrganizationId!,
      dto.active,
    );
  }
}
