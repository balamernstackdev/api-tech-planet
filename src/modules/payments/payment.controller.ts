import { Request, Response, NextFunction } from 'express';
import { PaymentService } from './payment.service';

export class PaymentController {
  private service = new PaymentService();

  public createPayment = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { orderId } = req.body;
      const data = await this.service.createPayment(orderId, req.user!.id);
      res.json({ success: true, data });
    } catch (e) { next(e); }
  };

  public webhook = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.handleWebhook(req);
      res.json({ success: true, ...data });
    } catch (e) { next(e); }
  };
}
