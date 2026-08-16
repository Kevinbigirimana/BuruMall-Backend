import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';

// Re-export all queues in one place for easy reference
@Module({
  imports: [
    BullModule.registerQueue(
      { name: 'notifications' },
      { name: 'order-expiration' },
      { name: 'payment-reconciliation' },
      { name: 'seller-payout' },
    ),
  ],
  exports: [BullModule],
})
export class QueueModule {}
