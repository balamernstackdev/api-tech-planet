import { prisma } from '../../config/database';

export class MessageService {
  
  static async addMessage(ticketId: string, senderId: string, senderType: string, content: string, isInternal: boolean = false) {
    return prisma.$transaction(async (tx) => {
      const ticket = await tx.supportTicket.findUnique({ where: { id: ticketId }});
      if (!ticket) throw new Error('Ticket not found');

      const message = await tx.supportMessage.create({
        data: {
          ticketId,
          senderId,
          senderType,
          content,
          isInternal
        }
      });

      // Update SLA first response if this is the first agent reply
      const updateData: any = {};
      if (senderType === 'AGENT' && !isInternal && !ticket.firstResponseAt) {
        updateData.firstResponseAt = new Date();
      }

      // Automatically change status based on who replied
      if (senderType === 'CUSTOMER' && ticket.status === 'WAITING_FOR_CUSTOMER') {
        updateData.status = 'OPEN';
        
        await tx.supportTicketHistory.create({
          data: {
            ticketId,
            actorId: senderId,
            action: 'STATUS_CHANGED',
            details: { oldStatus: ticket.status, newStatus: 'OPEN', reason: 'Customer replied' }
          }
        });
      } else if (senderType === 'AGENT' && !isInternal && ticket.status === 'OPEN') {
        updateData.status = 'WAITING_FOR_CUSTOMER';
        
        await tx.supportTicketHistory.create({
          data: {
            ticketId,
            actorId: senderId,
            action: 'STATUS_CHANGED',
            details: { oldStatus: ticket.status, newStatus: 'WAITING_FOR_CUSTOMER', reason: 'Agent replied' }
          }
        });
      }

      // Always touch updated at
      updateData.updatedAt = new Date();

      await tx.supportTicket.update({
        where: { id: ticketId },
        data: updateData
      });

      // Log internal note creation in history
      if (isInternal) {
        await tx.supportTicketHistory.create({
          data: {
            ticketId,
            actorId: senderId,
            action: 'NOTE_ADDED',
            details: {}
          }
        });
      }

      return message;
    });
  }
}
