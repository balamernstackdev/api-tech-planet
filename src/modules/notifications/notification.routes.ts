import { Router } from 'express';
import { NotificationController } from './notification.controller';
import { requireAuth, requirePermission } from '../../middleware/authMiddleware';

const controller = new NotificationController();

export const customerNotificationRouter = Router();
customerNotificationRouter.use(requireAuth);

// Customer Preferences
customerNotificationRouter.get('/preferences', controller.getPreferences);
customerNotificationRouter.put('/preferences', controller.updatePreference);

// Customer Notifications
customerNotificationRouter.get('/', controller.getCustomerNotifications);
customerNotificationRouter.patch('/read-all', controller.markAllAsRead);
customerNotificationRouter.patch('/:id/read', controller.markAsRead);
customerNotificationRouter.delete('/:id', controller.deleteNotification);

// Admin Notifications
export const adminNotificationRouter = Router();
adminNotificationRouter.use(requireAuth, requirePermission('MANAGE_NOTIFICATIONS'));

adminNotificationRouter.get('/', controller.getAdminNotifications);
adminNotificationRouter.patch('/:id/read', controller.adminMarkAsRead);
adminNotificationRouter.post('/broadcast', controller.broadcast);
