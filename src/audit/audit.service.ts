import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { AuditAction } from '@prisma/client';

interface AuditLogParams {
  actor: string;
  action: AuditAction;
  entity: string;
  entityId: string;
  metadata?: Record<string, any>;
  ipAddress?: string;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private prisma: PrismaService) {}

  async log(params: AuditLogParams): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          actor: params.actor,
          action: params.action,
          entity: params.entity,
          entityId: params.entityId,
          metadata: params.metadata ?? {},
          ipAddress: params.ipAddress,
        },
      });
    } catch (error) {
      // Audit logging should never break the main flow
      this.logger.error(`Failed to write audit log: ${error.message}`);
    }
  }
}
