import { Request, Response, NextFunction } from 'express';
import { CheckoutService } from './checkout.service';
import { z } from 'zod';

const validateCheckoutSchema = z.object({
  addressId: z.string().optional(),
  deliveryMethod: z.enum(['STANDARD', 'EXPRESS']).default('STANDARD'),
  couponCode: z.string().optional(),
  loyaltyPoints: z.number().optional()
});

export class CheckoutController {
  private service = new CheckoutService();

  public validateCheckout = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const payload = validateCheckoutSchema.parse(req.body);
      const data = await this.service.validateCheckout(req, res, payload);
      res.json({ success: true, data });
    } catch (e) {
      next(e);
    }
  };
}
