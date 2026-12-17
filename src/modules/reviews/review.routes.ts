import { Router } from 'express';
import { ReviewController } from './review.controller';
import { requireAuth, requirePermission } from '../../middleware/authMiddleware';
import { validate } from '../../middleware/validate';
import { createReviewSchema, getReviewsSchema, moderateReviewSchema, updateReviewSchema } from './review.validator';

export const publicProductReviewRouter = Router({ mergeParams: true });
const controller = new ReviewController();

publicProductReviewRouter.get('/', validate(getReviewsSchema), controller.getProductReviews);
publicProductReviewRouter.get('/summary', controller.getProductRatingSummary);
publicProductReviewRouter.post('/', requireAuth, validate(createReviewSchema), controller.createReview);
publicProductReviewRouter.get('/eligibility', requireAuth, controller.checkEligibility);

export const customerReviewRouter = Router();
customerReviewRouter.use(requireAuth);
customerReviewRouter.get('/', controller.getCustomerReviews);
customerReviewRouter.put('/:id', validate(updateReviewSchema), controller.updateReview);
customerReviewRouter.delete('/:id', controller.deleteReview);

export const adminReviewRouter = Router();
adminReviewRouter.use(requireAuth, requirePermission('MANAGE_REVIEWS'));
adminReviewRouter.get('/', validate(getReviewsSchema), controller.getAdminReviews);
adminReviewRouter.get('/:id', controller.getAdminReviewById);
adminReviewRouter.post('/:id/moderate/:action', validate(moderateReviewSchema), controller.moderateReview);
