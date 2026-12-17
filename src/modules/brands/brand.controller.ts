import { Request, Response, NextFunction } from 'express';
import { BrandService } from './brand.service';

import { BrandImageService } from '../../services/brandImageService';

export class BrandController {
  private service = new BrandService();
  private imageService = new BrandImageService();

  public getPublicBrands = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.getPublicBrands();
      res.json({ success: true, data });
    } catch (error) { next(error); }
  };

  public getAdminBrands = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.getAdminBrands();
      res.json({ success: true, data });
    } catch (error) { next(error); }
  };

  public getBySlug = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.getBrandBySlug(req.params.slug as string);
      res.json({ success: true, data });
    } catch (error) { next(error); }
  };

  public create = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.createBrand(req.body);
      res.status(201).json({ success: true, message: 'Brand created', data });
    } catch (error) { next(error); }
  };

  public update = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.updateBrand(req.params.id as string, req.body);
      res.json({ success: true, message: 'Brand updated', data });
    } catch (error) { next(error); }
  };

  public delete = async (req: Request, res: Response, next: NextFunction) => {
    try {
      await this.service.deleteBrand(req.params.id as string);
      res.json({ success: true, message: 'Brand deleted' });
    } catch (error) { next(error); }
  };

  public generateBanner = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const finalUrl = await this.imageService.generateAndSaveBrandBanner(req.params.id as string);
      res.json({ success: true, message: 'Banner generated successfully', data: { banner: finalUrl } });
    } catch (error) { next(error); }
  };
}
