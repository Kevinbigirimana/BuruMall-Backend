import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { MockPaymentProvider } from './providers/mock.provider';
import { MobileMoneyProvider } from './providers/mobile-money.provider';
import { BankProvider } from './providers/bank.provider';
import { BurundiPayProvider } from './providers/burundipay.provider';

@Module({
  controllers: [PaymentsController],
  providers: [
    PaymentsService,
    MockPaymentProvider,
    MobileMoneyProvider,
    BankProvider,
    BurundiPayProvider,
  ],
  exports: [PaymentsService],
})
export class PaymentsModule {}
