import { Request, Response, NextFunction } from 'express';
import { ReviewService } from './review.service';

const service = new ReviewService();

export class ReviewController {
  
  createReview = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const review = await service.createReview(userId, req.body);
      res.status(201).json({ success: true, data: review });
    } catch (error) { next(error); }
  };

  updateReview = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const review = await service.updateReview(userId, req.params.id as string, req.body);
      res.json({ success: true, data: review });
    } catch (error) { next(error); }
  };

  deleteReview = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      await service.deleteReview(userId, req.params.id as string);
      res.json({ success: true, message: 'Review deleted successfully' });
    } catch (error) { next(error); }
  };

  getProductReviews = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await service.getProductReviews(req.params.productId as string, req.query);
      res.json({ success: true, data: result });
    } catch (error) { next(error); }
  };

  getProductRatingSummary = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const summary = await service.getProductRatingSummary(req.params.productId as string);
      res.json({ success: true, data: summary });
    } catch (error) { next(error); }
  };

  getCustomerReviews = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const reviews = await service.getCustomerReviews(userId);
      res.json({ success: true, data: reviews });
    } catch (error) { next(error); }
  };

  checkEligibility = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const eligible = await service.canCustomerReview(userId, req.params.productId as string);
      res.json({ success: true, data: { eligible } });
    } catch (error) { next(error); }
  };

  getAdminReviews = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await service.getAdminReviews(req.query);
      res.json({ success: true, data: result });
    } catch (error) { next(error); }
  };

  getAdminReviewById = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const review = await service.getAdminReviewById(req.params.id as string);
      res.json({ success: true, data: review });
    } catch (error) { next(error); }
  };

  moderateReview = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const action = req.params.action as string;
      const review = await service.moderateReview(
        req.params.id as string, 
        action.toUpperCase() as 'APPROVE'|'REJECT'|'HIDE'
      );
      res.json({ success: true, data: review });
    } catch (error) { next(error); }
  };
}
