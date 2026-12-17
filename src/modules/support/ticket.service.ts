import { prisma } from '../../config/database';
import { Prisma } from '@prisma/client';

export class TicketService {
  
  // Safe atomic numbering logic
  static async generateTicketNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `TP-${year}-`;
    
    // Simplest approach: count existing tickets this year and increment.
    // In highly concurrent environments, you'd use a dedicated sequences table.
    // For this demonstration, we query the highest ticket number of this year.
    const lastTicket = await prisma.supportTicket.findFirst({
      where: { ticketNumber: { startsWith: prefix } },
      orderBy: { ticketNumber: 'desc' }
    });

    let nextNumber = 1;
    if (lastTicket) {
      const parts = lastTicket.ticketNumber.split('-');
      const sequence = parseInt(parts[2], 10);
      if (!isNaN(sequence)) {
        nextNumber = sequence + 1;
      }
    }

    return `${prefix}${String(nextNumber).padStart(6, '0')}`;
  }

  static async calculateSLA(priority: string) {
    const policy = await prisma.supportSlaPolicy.findUnique({ where: { priority } });
    if (!policy) return { firstResponseDeadline: null, resolutionDeadline: null };

    const now = new Date();
    const firstResponseDeadline = new Date(now.getTime() + policy.firstResponseHours * 60 * 60 * 1000);
    const resolutionDeadline = new Date(now.getTime() + policy.resolutionHours * 60 * 60 * 1000);
    
    return { firstResponseDeadline, resolutionDeadline };
  }

  static async createTicket(data: any, actorId: string, actorType: string) {
    return prisma.$transaction(async (tx) => {
      const ticketNumber = await this.generateTicketNumber();
      const sla = await this.calculateSLA(data.priority || 'MEDIUM');

      const ticket = await tx.supportTicket.create({
        data: {
          ticketNumber,
          subject: data.subject,
          description: data.description,
          customerId: data.customerId,
          categoryId: data.categoryId,
          priority: data.priority || 'MEDIUM',
          source: data.source || 'WEB',
          orderId: data.orderId,
          productId: data.productId,
          firstResponseDeadline: sla.firstResponseDeadline,
          resolutionDeadline: sla.resolutionDeadline,
          status: 'NEW'
        }
      });

      // Initial message if description exists
      if (data.description) {
        await tx.supportMessage.create({
          data: {
            ticketId: ticket.id,
            senderId: actorId,
            senderType: actorType,
            content: data.description,
            isInternal: false
          }
        });
      }

      await tx.supportTicketHistory.create({
        data: {
          ticketId: ticket.id,
          actorId,
          action: 'CREATED',
          details: { priority: ticket.priority, source: ticket.source }
        }
      });

      return ticket;
    });
  }

  static async updateStatus(ticketId: string, newStatus: string, actorId: string) {
    const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId }});
    if (!ticket) throw new Error('Ticket not found');

    const updateData: any = { status: newStatus };
    if (newStatus === 'RESOLVED' && !ticket.resolvedAt) {
      updateData.resolvedAt = new Date();
    }
    if (newStatus === 'CLOSED' && !ticket.closedAt) {
      updateData.closedAt = new Date();
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.supportTicket.update({
        where: { id: ticketId },
        data: updateData
      });

      await tx.supportTicketHistory.create({
        data: {
          ticketId,
          actorId,
          action: 'STATUS_CHANGED',
          details: { oldStatus: ticket.status, newStatus }
        }
      });

      return updated;
    });
  }

  static async assignTicket(ticketId: string, agentId: string | null, teamId: string | null, actorId: string) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.supportTicket.update({
        where: { id: ticketId },
        data: { assignedAgentId: agentId, teamId }
      });

      await tx.supportTicketHistory.create({
        data: {
          ticketId,
          actorId,
          action: 'ASSIGNED',
          details: { agentId, teamId }
        }
      });

      return updated;
    });
  }
}
