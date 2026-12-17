import { Request, Response, NextFunction } from 'express';
import { CustomerService } from './customer.service';

export class CustomerController {
  private service = new CustomerService();

  // ─── Profile ──────────────────────────────────────────────────────────────

  public getProfile = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.getProfile(req.user!.id);
      res.json({ success: true, message: 'Profile fetched', data });
    } catch (e) { next(e); }
  };

  public updateProfile = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.updateProfile(req.user!.id, req.body);
      res.json({ success: true, message: 'Profile updated', data });
    } catch (e) { next(e); }
  };

  public changePassword = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { currentPassword, newPassword } = req.body;
      await this.service.changePassword(req.user!.id, currentPassword, newPassword);
      res.json({ success: true, message: 'Password changed successfully' });
    } catch (e) { next(e); }
  };

  // ─── Addresses ────────────────────────────────────────────────────────────

  public getAddresses = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.getAddresses(req.user!.id);
      res.json({ success: true, data });
    } catch (e) { next(e); }
  };

  public getAddress = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.getAddress(req.params.id as string, req.user!.id);
      res.json({ success: true, data });
    } catch (e) { next(e); }
  };

  public createAddress = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.createAddress(req.user!.id, req.body);
      res.status(201).json({ success: true, message: 'Address created', data });
    } catch (e) { next(e); }
  };

  public updateAddress = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.updateAddress(req.params.id as string, req.user!.id, req.body);
      res.json({ success: true, message: 'Address updated', data });
    } catch (e) { next(e); }
  };

  public deleteAddress = async (req: Request, res: Response, next: NextFunction) => {
    try {
      await this.service.deleteAddress(req.params.id as string, req.user!.id);
      res.json({ success: true, message: 'Address deleted' });
    } catch (e) { next(e); }
  };
}
