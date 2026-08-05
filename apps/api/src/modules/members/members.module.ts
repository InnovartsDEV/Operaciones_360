import { Module } from '@nestjs/common';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { MembersController } from './infrastructure/http/members.controller';
import { PrismaMemberRepository } from './infrastructure/persistence/prisma-member.repository';
import { MembersService } from './application/members.service';
import { MEMBER_REPOSITORY } from './domain/ports/member.repository.port';
import { AreasModule } from '../areas/areas.module';

@Module({
  imports: [AuthModule, AreasModule],
  controllers: [MembersController],
  providers: [
    MembersService,
    { provide: MEMBER_REPOSITORY, useClass: PrismaMemberRepository },
  ],
  exports: [MembersService, MEMBER_REPOSITORY],
})
export class MembersModule {}
