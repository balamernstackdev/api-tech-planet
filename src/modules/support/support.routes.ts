import { Router } from 'express';
import { requireAuth, requireRoles } from '../../middleware/authMiddleware';
import { prisma } from '../../config/database';
import { TicketService } from './ticket.service';
import { MessageService } from './message.service';

const router = Router();

// ==========================================
// CUSTOMER ENDPOINTS (/api/support/...)
// ==========================================

router.get('/customer/tickets', requireAuth, async (req: any, res, next) => {
  try {
    const tickets = await prisma.supportTicket.findMany({
      where: { customerId: req.user.id },
      include: { category: true, assignedAgent: { select: { firstName: true, lastName: true }}},
      orderBy: { updatedAt: 'desc' }
    });
    res.json({ success: true, data: tickets });
  } catch (e) { next(e); }
});

router.post('/customer/tickets', requireAuth, async (req: any, res, next) => {
  try {
    const data = { ...req.body, customerId: req.user.id };
    const ticket = await TicketService.createTicket(data, req.user.id, 'CUSTOMER');
    res.json({ success: true, data: ticket });
  } catch (e) { next(e); }
});

router.get('/customer/tickets/:id', requireAuth, async (req: any, res, next) => {
  try {
    const ticket = await prisma.supportTicket.findFirst({
      where: { id: req.params.id, customerId: req.user.id },
      include: {
        category: true,
        order: { select: { orderNumber: true, status: true, totalAmount: true }},
        messages: {
          where: { isInternal: false },
          orderBy: { createdAt: 'asc' },
          include: { sender: { select: { firstName: true, lastName: true, role: { select: { name: true } } } } }
        }
      }
    });
    if (!ticket) return res.status(404).json({ success: false, message: 'Ticket not found' });
    res.json({ success: true, data: ticket });
  } catch (e) { next(e); }
});

router.post('/customer/tickets/:id/messages', requireAuth, async (req: any, res, next) => {
  try {
    // Verify ownership
    const ticket = await prisma.supportTicket.findFirst({ where: { id: req.params.id, customerId: req.user.id }});
    if (!ticket) return res.status(404).json({ success: false, message: 'Ticket not found' });

    const message = await MessageService.addMessage(ticket.id, req.user.id, 'CUSTOMER', req.body.content, false);
    res.json({ success: true, data: message });
  } catch (e) { next(e); }
});

// ==========================================
// ADMIN ENDPOINTS (/api/admin/support/...)
// ==========================================
const adminRouter = Router();
adminRouter.use(requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN', 'STAFF'));

adminRouter.get('/dashboard', async (req, res, next) => {
  try {
    const total = await prisma.supportTicket.count();
    const open = await prisma.supportTicket.count({ where: { status: 'OPEN' } });
    const newT = await prisma.supportTicket.count({ where: { status: 'NEW' } });
    const pending = await prisma.supportTicket.count({ where: { status: 'WAITING_FOR_CUSTOMER' } });
    const resolved = await prisma.supportTicket.count({ where: { status: 'RESOLVED' } });
    const unassigned = await prisma.supportTicket.count({ where: { assignedAgentId: null } });
    
    // SLA Overdue (resolutionDeadline < now AND status not RESOLVED/CLOSED)
    const overdue = await prisma.supportTicket.count({
      where: {
        resolutionDeadline: { lt: new Date() },
        status: { notIn: ['RESOLVED', 'CLOSED'] }
      }
    });

    res.json({
      success: true,
      data: {
        metrics: { total, open, new: newT, pending, resolved, unassigned, overdue }
      }
    });
  } catch (e) { next(e); }
});

adminRouter.get('/tickets', async (req: any, res, next) => {
  try {
    const { status, priority } = req.query;
    const where: any = {};
    if (status) where.status = status;
    if (priority) where.priority = priority;

    const tickets = await prisma.supportTicket.findMany({
      where,
      include: {
        customer: { select: { firstName: true, lastName: true, email: true }},
        assignedAgent: { select: { firstName: true, lastName: true }},
        category: true
      },
      orderBy: { updatedAt: 'desc' }
    });
    res.json({ success: true, data: tickets });
  } catch (e) { next(e); }
});

adminRouter.get('/tickets/:id', async (req, res, next) => {
  try {
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: req.params.id },
      include: {
        customer: { select: { id: true, firstName: true, lastName: true, email: true, createdAt: true }},
        category: true,
        team: true,
        assignedAgent: { select: { id: true, firstName: true, lastName: true }},
        order: true,
        messages: {
          orderBy: { createdAt: 'asc' },
          include: { sender: { select: { firstName: true, lastName: true } } }
        },
        history: {
          orderBy: { createdAt: 'desc' }
        }
      }
    });
    res.json({ success: true, data: ticket });
  } catch (e) { next(e); }
});

adminRouter.patch('/tickets/:id', async (req: any, res, next) => {
  try {
    const { status, assignedAgentId, teamId, priority } = req.body;
    let ticket = await prisma.supportTicket.findUnique({ where: { id: req.params.id }});
    
    if (status && status !== ticket?.status) {
      ticket = await TicketService.updateStatus(req.params.id, status, req.user.id);
    }
    
    if (assignedAgentId !== undefined || teamId !== undefined) {
      ticket = await TicketService.assignTicket(
        req.params.id, 
        assignedAgentId || ticket?.assignedAgentId, 
        teamId || ticket?.teamId, 
        req.user.id
      );
    }
    
    res.json({ success: true, data: ticket });
  } catch (e) { next(e); }
});

adminRouter.post('/tickets/:id/messages', async (req: any, res, next) => {
  try {
    const { content, isInternal } = req.body;
    const message = await MessageService.addMessage(req.params.id, req.user.id, 'AGENT', content, isInternal);
    res.json({ success: true, data: message });
  } catch (e) { next(e); }
});

router.use('/admin/support', adminRouter);

export default router;
