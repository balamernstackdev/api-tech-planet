import { prisma } from '../../config/database';
import { AppError } from '../../utils/AppError';

export type NotificationChannel = 'IN_APP' | 'EMAIL' | 'SMS' | 'PUSH';
export type NotificationPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';
export type NotificationCategory = 'ORDER' | 'PAYMENT' | 'SHIPPING' | 'REVIEW' | 'PROMOTION' | 'SYSTEM' | 'SECURITY';
export type RecipientType = 'CUSTOMER' | 'ADMIN_ROLE' | 'ADMIN_USER';

export interface CreateNotificationDto {
  recipientType: RecipientType;
  recipientId: string;
  type: string;
  category: NotificationCategory;
  priority?: NotificationPriority;
  title: string;
  message: string;
  entityType?: string;
  entityId?: string;
  channels?: NotificationChannel[];
}

export class NotificationService {
  /**
   * Create a notification and record delivery attempts for specified channels
   */
  async createNotification(data: CreateNotificationDto) {
    const channels = data.channels || ['IN_APP'];
    
    // Check user preferences if it's a customer
    let activeChannels = channels;
    if (data.recipientType === 'CUSTOMER') {
      const preferences = await prisma.notificationPreference.findMany({
        where: {
          userId: data.recipientId,
          category: data.category,
        }
      });
      
      if (preferences.length > 0) {
        activeChannels = channels.filter(channel => {
          // SECURITY notifications cannot be opted out of
          if (data.category === 'SECURITY') return true;
          
          const pref = preferences.find(p => p.channel === channel);
          // If a preference exists and it's disabled, filter it out
          if (pref && !pref.enabled) return false;
          
          return true;
        });
      }
    }

    const notification = await prisma.notification.create({
      data: {
        recipientType: data.recipientType,
        recipientId: data.recipientId,
        type: data.type,
        category: data.category,
        priority: data.priority || 'NORMAL',
        title: data.title,
        message: data.message,
        entityType: data.entityType,
        entityId: data.entityId,
        deliveries: {
          create: activeChannels.map(channel => ({
            channel,
            status: channel === 'IN_APP' ? 'DELIVERED' : 'PENDING'
          }))
        }
      },
      include: {
        deliveries: true
      }
    });

    // We can dispatch actual emails/SMS here asynchronously via queues
    // For now, it records them as PENDING (or DELIVERED for IN_APP)

    return notification;
  }

  async getCustomerNotifications(userId: string, query: any = {}) {
    const page = parseInt(query.page) || 1;
    const limit = parseInt(query.limit) || 20;
    const skip = (page - 1) * limit;

    const where: any = {
      recipientType: 'CUSTOMER',
      recipientId: userId,
      status: { not: 'ARCHIVED' }
    };

    if (query.status) where.status = query.status;
    if (query.category) where.category = query.category;

    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.notification.count({ where })
    ]);

    return {
      notifications,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      unreadCount: await this.getUnreadCount(userId, 'CUSTOMER')
    };
  }

  async getAdminNotifications(query: any = {}) {
    const page = parseInt(query.page) || 1;
    const limit = parseInt(query.limit) || 50;
    const skip = (page - 1) * limit;

    const where: any = {
      recipientType: { in: ['ADMIN_ROLE', 'ADMIN_USER'] },
      status: { not: 'ARCHIVED' }
    };

    if (query.status) where.status = query.status;
    if (query.priority) where.priority = query.priority;
    if (query.category) where.category = query.category;

    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.notification.count({ where })
    ]);

    return {
      notifications,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      unreadCount: await this.getUnreadCount('ALL_ADMINS', 'ADMIN_ROLE')
    };
  }

  async getUnreadCount(recipientId: string, recipientType: RecipientType) {
    return prisma.notification.count({
      where: {
        recipientId,
        recipientType,
        status: 'UNREAD'
      }
    });
  }

  async markAsRead(notificationId: string, recipientId: string) {
    const notification = await prisma.notification.findFirst({
      where: { id: notificationId }
    });

    if (!notification) throw new AppError('Notification not found', 404);
    
    // Only verify recipient if it's not a generic admin broadcast
    if (notification.recipientType === 'CUSTOMER' && notification.recipientId !== recipientId) {
      throw new AppError('Forbidden', 403);
    }

    return prisma.notification.update({
      where: { id: notificationId },
      data: {
        status: 'READ',
        readAt: new Date()
      }
    });
  }

  async markAllAsRead(recipientId: string, recipientType: RecipientType) {
    return prisma.notification.updateMany({
      where: {
        recipientId,
        recipientType,
        status: 'UNREAD'
      },
      data: {
        status: 'READ',
        readAt: new Date()
      }
    });
  }

  async deleteNotification(notificationId: string, recipientId: string) {
    const notification = await prisma.notification.findFirst({
      where: { id: notificationId }
    });

    if (!notification) throw new AppError('Notification not found', 404);
    
    if (notification.recipientType === 'CUSTOMER' && notification.recipientId !== recipientId) {
      throw new AppError('Forbidden', 403);
    }

    // Soft delete/archive logic
    return prisma.notification.update({
      where: { id: notificationId },
      data: { status: 'ARCHIVED' }
    });
  }

  // Preferences
  async getPreferences(userId: string) {
    return prisma.notificationPreference.findMany({
      where: { userId }
    });
  }

  async updatePreference(userId: string, category: string, channel: string, enabled: boolean) {
    if (category === 'SECURITY') {
      throw new AppError('Cannot opt out of security notifications', 400);
    }

    return prisma.notificationPreference.upsert({
      where: {
        userId_category_channel: {
          userId,
          category,
          channel
        }
      },
      update: { enabled },
      create: {
        userId,
        category,
        channel,
        enabled
      }
    });
  }
}
