import { Request, Response, NextFunction } from 'express';
import { CouponService } from './coupon.service';

export class CouponController {
  private service = new CouponService();

  public getCoupons = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.getCoupons();
      res.json({ success: true, data });
    } catch (e) { next(e); }
  };

  public getCoupon = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.getCoupon(req.params.id as string);
      res.json({ success: true, data });
    } catch (e) { next(e); }
  };

  public createCoupon = async (req: Request, res: Response, next: NextFunction) => {
    try {
      // In a real implementation we would use Zod to validate req.body
      const data = await this.service.createCoupon({
        ...req.body,
        startDate: new Date(req.body.startDate),
        endDate: new Date(req.body.endDate)
      });
      res.status(201).json({ success: true, message: 'Coupon created', data });
    } catch (e) { next(e); }
  };

  public updateCoupon = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const dataToUpdate = { ...req.body };
      if (dataToUpdate.startDate) dataToUpdate.startDate = new Date(dataToUpdate.startDate);
      if (dataToUpdate.endDate) dataToUpdate.endDate = new Date(dataToUpdate.endDate);

      const data = await this.service.updateCoupon(req.params.id as string, dataToUpdate);
      res.json({ success: true, message: 'Coupon updated', data });
    } catch (e) { next(e); }
  };

  public deleteCoupon = async (req: Request, res: Response, next: NextFunction) => {
    try {
      await this.service.deleteCoupon(req.params.id as string);
      res.json({ success: true, message: 'Coupon deleted' });
    } catch (e) { next(e); }
  };

  // Used by checkout endpoints to validate via API without placing order
  public validateCoupon = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { code, subtotal } = req.body;
      const { coupon, discountAmount } = await this.service.validateCoupon(code, req.user!.id, subtotal);
      res.json({ success: true, data: { coupon, discountAmount } });
    } catch (e) { next(e); }
  };
}
