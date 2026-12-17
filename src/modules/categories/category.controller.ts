import { Request, Response, NextFunction } from 'express';
import { CategoryService } from './category.service';

import { CategoryImageService } from '../../services/categoryImageService';

export class CategoryController {
  private service = new CategoryService();
  private imageService = new CategoryImageService();

  public getPublicCategories = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.getPublicCategories();
      res.json({ success: true, data });
    } catch (error) { next(error); }
  };

  public getMegaMenu = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.getMegaMenuData();
      res.json({ success: true, data });
    } catch (error) { next(error); }
  };

  public getAdminCategories = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.getAdminCategories();
      res.json({ success: true, data });
    } catch (error) { next(error); }
  };

  public getBySlug = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.getCategoryBySlug(req.params.slug as string);
      res.json({ success: true, data });
    } catch (error) { next(error); }
  };

  public create = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.createCategory(req.body);
      res.status(201).json({ success: true, message: 'Category created', data });
    } catch (error) { next(error); }
  };

  public update = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.updateCategory(req.params.id as string, req.body);
      res.json({ success: true, message: 'Category updated', data });
    } catch (error) { next(error); }
  };

  public delete = async (req: Request, res: Response, next: NextFunction) => {
    try {
      await this.service.deleteCategory(req.params.id as string);
      res.json({ success: true, message: 'Category deleted' });
    } catch (error) { next(error); }
  };

  public generateImage = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const finalUrl = await this.imageService.generateAndSaveCategoryImage(req.params.id as string);
      res.json({ success: true, message: 'Image generated successfully', data: { image: finalUrl } });
    } catch (error) { next(error); }
  };
}
