import { ReviewRepository } from './review.repository';
import { AppError } from '../../utils/AppError';
import { NotificationService } from '../notifications/notification.service';

export class ReviewService {
  private repository = new ReviewRepository();
  private notificationService = new NotificationService();

  async createReview(userId: string, data: { productId: string, rating: number, title?: string, comment?: string }) {
    // 1. Check if eligible
    const orderItem = await this.repository.findEligibleOrderItem(userId, data.productId);
    if (!orderItem) {
      throw new AppError('You are not eligible to review this product or have already reviewed it.', 403);
    }

    // 2. Create review
    const review = await this.repository.create({
      productId: data.productId,
      userId,
      orderItemId: orderItem.id,
      rating: data.rating,
      title: data.title,
      comment: data.comment,
      status: 'PENDING'
    });

    // Send Admin Alert for pending review
    this.notificationService.createNotification({
      recipientType: 'ADMIN_ROLE',
      recipientId: 'ALL_ADMINS',
      type: 'NEW_REVIEW_PENDING',
      category: 'REVIEW',
      title: 'New Review Pending Moderation',
      message: `A new review for product ${data.productId} requires moderation.`,
      entityType: 'Review',
      entityId: review.id,
    }).catch(console.error);

    return review;
  }

  async updateReview(userId: string, reviewId: string, data: { rating?: number, title?: string, comment?: string }) {
    const existing = await this.repository.findById(reviewId);
    if (!existing) throw new AppError('Review not found', 404);
    if (existing.userId !== userId) throw new AppError('Forbidden', 403);

    const updated = await this.repository.update(reviewId, {
      ...data,
      status: 'PENDING' // Edits require re-approval
    });

    // If it was APPROVED before, recalculate ratings
    if (existing.status === 'APPROVED') {
      await this.recalculateProductRating(existing.productId);
    }

    return updated;
  }

  async deleteReview(userId: string, reviewId: string) {
    const existing = await this.repository.findById(reviewId);
    if (!existing) throw new AppError('Review not found', 404);
    if (existing.userId !== userId) throw new AppError('Forbidden', 403);

    // Using soft delete or just hard delete. Let's hard delete for user, or change to HIDDEN if business logic dictates. The prompt says "Do not blindly hard-delete... consider soft delete or status = HIDDEN based on architecture". Let's use hard delete if Prisma has Cascade or just delete. Actually, prompt says: "Do not blindly hard-delete review records if audit/history is required. Consider soft delete or status = HIDDEN". 
    // Since there's no deletedAt column in schema, we will set status = 'HIDDEN'.
    const deleted = await this.repository.update(reviewId, { status: 'HIDDEN' });

    if (existing.status === 'APPROVED') {
      await this.recalculateProductRating(existing.productId);
    }
    return deleted;
  }

  async getProductReviews(productId: string, params: any) {
    return this.repository.findAllForProduct(productId, params);
  }

  async getCustomerReviews(userId: string) {
    return this.repository.findAllForCustomer(userId);
  }

  async getAdminReviews(params: any) {
    return this.repository.findAllForAdmin(params);
  }

  async getAdminReviewById(id: string) {
    const review = await this.repository.findById(id);
    if (!review) throw new AppError('Review not found', 404);
    return review;
  }

  async moderateReview(id: string, action: 'APPROVE' | 'REJECT' | 'HIDE') {
    const review = await this.repository.findById(id);
    if (!review) throw new AppError('Review not found', 404);

    let status = review.status;
    if (action === 'APPROVE') status = 'APPROVED';
    else if (action === 'REJECT') status = 'REJECTED';
    else if (action === 'HIDE') status = 'HIDDEN';

    const updated = await this.repository.update(id, { status });

    // Recalculate if status changed to/from APPROVED
    if (review.status === 'APPROVED' || updated.status === 'APPROVED') {
      await this.recalculateProductRating(review.productId);
    }

    // Send customer notification if status changed to APPROVED or REJECTED
    if (review.status === 'PENDING' && (action === 'APPROVE' || action === 'REJECT')) {
      this.notificationService.createNotification({
        recipientType: 'CUSTOMER',
        recipientId: updated.userId,
        type: action === 'APPROVE' ? 'REVIEW_APPROVED' : 'REVIEW_REJECTED',
        category: 'REVIEW',
        title: action === 'APPROVE' ? 'Review Approved' : 'Review Rejected',
        message: action === 'APPROVE' 
          ? 'Your review has been approved and is now public.' 
          : 'Your review was rejected because it did not meet our guidelines.',
        entityType: 'Review',
        entityId: updated.id,
        channels: ['IN_APP', 'EMAIL']
      }).catch(console.error);
    }

    return updated;
  }

  async canCustomerReview(userId: string, productId: string) {
    const orderItem = await this.repository.findEligibleOrderItem(userId, productId);
    return !!orderItem;
  }

  async recalculateProductRating(productId: string) {
    const { averageRating, totalReviews } = await this.repository.getProductRatingAggregation(productId);
    await this.repository.updateProductRatingCache(productId, averageRating, totalReviews);
  }

  async getProductRatingSummary(productId: string) {
    return this.repository.getProductRatingAggregation(productId);
  }
}
