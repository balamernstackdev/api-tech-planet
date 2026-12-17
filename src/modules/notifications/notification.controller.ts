import { Request, Response, NextFunction } from 'express';
import { NotificationService } from './notification.service';

const service = new NotificationService();

export class NotificationController {
  
  // Customer methods
  getCustomerNotifications = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await service.getCustomerNotifications(req.user!.id, req.query);
      res.json({ success: true, data: result });
    } catch (error) { next(error); }
  };

  markAsRead = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await service.markAsRead(req.params.id as string, req.user!.id);
      res.json({ success: true, data: result });
    } catch (error) { next(error); }
  };

  markAllAsRead = async (req: Request, res: Response, next: NextFunction) => {
    try {
      await service.markAllAsRead(req.user!.id, 'CUSTOMER');
      res.json({ success: true, message: 'All notifications marked as read' });
    } catch (error) { next(error); }
  };

  deleteNotification = async (req: Request, res: Response, next: NextFunction) => {
    try {
      await service.deleteNotification(req.params.id as string, req.user!.id);
      res.json({ success: true, message: 'Notification archived' });
    } catch (error) { next(error); }
  };

  // Admin methods
  getAdminNotifications = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await service.getAdminNotifications(req.query);
      res.json({ success: true, data: result });
    } catch (error) { next(error); }
  };

  adminMarkAsRead = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await service.markAsRead(req.params.id as string, 'ALL_ADMINS');
      res.json({ success: true, data: result });
    } catch (error) { next(error); }
  };

  broadcast = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { title, message, category, priority, channels } = req.body;
      
      // We implement a simplified broadcast that sends one generic CUSTOMER notification
      // (or we would queue an event for every customer, but we keep it simple for now).
      const notification = await service.createNotification({
        recipientType: 'CUSTOMER',
        recipientId: 'BROADCAST', // Specific identifier for app-wide messages if needed
        title,
        message,
        category,
        priority,
        type: 'SYSTEM_BROADCAST',
        channels
      });
      
      res.status(201).json({ success: true, data: notification });
    } catch (error) { next(error); }
  };

  // Preferences
  getPreferences = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await service.getPreferences(req.user!.id);
      res.json({ success: true, data: result });
    } catch (error) { next(error); }
  };

  updatePreference = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { category, channel, enabled } = req.body;
      const result = await service.updatePreference(req.user!.id, category, channel, enabled);
      res.json({ success: true, data: result });
    } catch (error) { next(error); }
  };
}
