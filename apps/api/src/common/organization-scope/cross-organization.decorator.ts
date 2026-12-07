import { SetMetadata } from '@nestjs/common';

export const CROSS_ORGANIZATION = 'cross_organization';

export const CrossOrganization = () => SetMetadata(CROSS_ORGANIZATION, true);
