import { Router } from 'express';
import { OrderController } from './order.controller';
import { requireAuth, requirePermission } from '../../middleware/authMiddleware';

const adminRouter = Router();
const customerRouter = Router();
const controller = new OrderController();

// Customer
customerRouter.post('/', requireAuth, controller.createOrder);
customerRouter.get('/', requireAuth, controller.getCustomerOrders);
customerRouter.get('/:id', requireAuth, controller.getCustomerOrderById);
customerRouter.post('/:id/cancel', requireAuth, controller.cancelOrder);

// Admin
adminRouter.get('/', requireAuth, requirePermission('orders.read'), controller.getAdminOrders);
adminRouter.get('/:id', requireAuth, requirePermission('orders.read'), controller.getAdminOrderById);
adminRouter.patch('/:id/status', requireAuth, requirePermission('orders.update'), controller.updateOrderStatus);

export { adminRouter as adminOrderRouter, customerRouter as customerOrderRouter };
