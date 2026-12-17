import { Request, Response, NextFunction } from 'express';
import { OrderService } from './order.service';

export class OrderController {
  private service = new OrderService();

  public createOrder = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.createOrder(req, res, {
        addressId: req.body.addressId,
        deliveryMethod: req.body.deliveryMethod,
        couponCode: req.body.couponCode,
        paymentMethod: req.body.paymentMethod,
        idempotencyKey: req.headers['idempotency-key'] as string
      });
      res.status(201).json({ success: true, message: 'Order created successfully', data });
    } catch (e) { next(e); }
  };

  public getCustomerOrders = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.getCustomerOrders(req.user!.id, req.query);
      res.json({ success: true, data });
    } catch (e) { next(e); }
  };

  public getCustomerOrderById = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.getOrderById(req.params.id as string, req.user!.id);
      res.json({ success: true, data });
    } catch (e) { next(e); }
  };

  public cancelOrder = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.cancelOrder(req.params.id as string, req.user!.id);
      res.json({ success: true, message: 'Order cancelled', data });
    } catch (e) { next(e); }
  };

  // Admin
  public getAdminOrders = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.getCustomerOrders(undefined as any, req.query); // Will fetch all if undefined in service
      res.json({ success: true, data });
    } catch (e) { next(e); }
  };

  public getAdminOrderById = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.getOrderById(req.params.id as string);
      res.json({ success: true, data });
    } catch (e) { next(e); }
  };

  public updateOrderStatus = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.updateOrderStatus(req.params.id as string, req.body.status, req.user!.id);
      res.json({ success: true, message: 'Order status updated', data });
    } catch (e) { next(e); }
  };
}
