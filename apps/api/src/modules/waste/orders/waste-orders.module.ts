import { Global, Module } from '@nestjs/common';
import { ORDER_EXTENSION } from '../../pom/waste-requests/domain/ports/order-extension.port';
import { WasteOrderExtension } from './waste-order-extension';

@Global()
@Module({
  providers: [
    WasteOrderExtension,
    { provide: ORDER_EXTENSION, useExisting: WasteOrderExtension },
  ],
  exports: [ORDER_EXTENSION],
})
export class WasteOrdersModule {}
