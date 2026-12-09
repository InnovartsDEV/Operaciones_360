import { Global, Module } from '@nestjs/common';
import { CLIENT_EXTENSION } from '../../tms/clients/domain/ports/client-extension.port';
import { ITEM_EXTENSION } from '../../tms/waste-types/domain/ports/item-extension.port';
import { WasteClientExtension } from './waste-client-extension';
import { WasteItemExtension } from './waste-item-extension';

@Global()
@Module({
  providers: [
    WasteClientExtension,
    WasteItemExtension,
    { provide: CLIENT_EXTENSION, useExisting: WasteClientExtension },
    { provide: ITEM_EXTENSION, useExisting: WasteItemExtension },
  ],
  exports: [CLIENT_EXTENSION, ITEM_EXTENSION],
})
export class WasteProfilesModule {}
