import { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { bannerService } from './banner.service';
import { AppError } from '../../utils/AppError';

const ALLOWED_MIME_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB

export const bannerController = {
  async getPublicBanners(req: Request, res: Response, next: NextFunction) {
    try {
      const position = typeof req.query.position === 'string' ? req.query.position : 'HOME_HERO';
      const banners = await bannerService.getActiveBanners(position);
      res.json({ success: true, data: banners });
    } catch (error) {
      next(error);
    }
  },

  async listAdminBanners(req: Request, res: Response, next: NextFunction) {
    try {
      const position = typeof req.query.position === 'string' ? req.query.position : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const isActive =
        req.query.isActive === 'true'
          ? true
          : req.query.isActive === 'false'
            ? false
            : undefined;

      const banners = await bannerService.getAllBanners({ position, isActive, search });
      res.json({ success: true, data: banners });
    } catch (error) {
      next(error);
    }
  },

  async getAdminBanner(req: Request, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      const banner = await bannerService.getBannerById(id);
      res.json({ success: true, data: banner });
    } catch (error) {
      next(error);
    }
  },

  async createBanner(req: Request, res: Response, next: NextFunction) {
    try {
      const banner = await bannerService.createBanner(req.body);
      res.status(201).json({ success: true, data: banner });
    } catch (error) {
      next(error);
    }
  },

  async updateBanner(req: Request, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      const banner = await bannerService.updateBanner(id, req.body);
      res.json({ success: true, data: banner });
    } catch (error) {
      next(error);
    }
  },

  async deleteBanner(req: Request, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      await bannerService.deleteBanner(id);
      res.json({ success: true, message: 'Banner deleted successfully' });
    } catch (error) {
      next(error);
    }
  },

  async duplicateBanner(req: Request, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      const banner = await bannerService.duplicateBanner(id);
      res.status(201).json({ success: true, data: banner });
    } catch (error) {
      next(error);
    }
  },

  async reorderBanners(req: Request, res: Response, next: NextFunction) {
    try {
      const { orderedIds } = req.body;
      await bannerService.reorderBanners(orderedIds);
      res.json({ success: true, message: 'Banners reordered successfully' });
    } catch (error) {
      next(error);
    }
  },

  async uploadImage(req: Request, res: Response, next: NextFunction) {
    try {
      const { dataUrl, filename } = req.body as { dataUrl?: string; filename?: string };
      if (!dataUrl || typeof dataUrl !== 'string') {
        throw new AppError('Image dataUrl is required', 400);
      }

      const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (!match) {
        throw new AppError('Invalid image data format', 400);
      }

      const mimeType = match[1].toLowerCase();
      const ext = ALLOWED_MIME_TYPES[mimeType];
      if (!ext) {
        throw new AppError('Only JPG, PNG, and WEBP images are supported', 400);
      }

      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length > MAX_UPLOAD_BYTES) {
        throw new AppError('Image exceeds maximum size of 5MB', 400);
      }

      const uploadsDir = path.join(__dirname, '../../../public/uploads/banners');
      await fs.promises.mkdir(uploadsDir, { recursive: true });

      const baseSlug = (filename || 'banner')
        .replace(/\.[^/.]+$/, '')
        .toLowerCase()
        .replace(/[^a-z0-9-_]/g, '-')
        .slice(0, 40) || 'banner';
      const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
      const finalName = `${baseSlug}-${uniqueSuffix}${ext}`;
      const filePath = path.join(uploadsDir, finalName);

      await fs.promises.writeFile(filePath, buffer);

      res.status(201).json({
        success: true,
        data: {
          url: `/uploads/banners/${finalName}`,
          filename: finalName,
          size: buffer.length,
        },
      });
    } catch (error) {
      next(error);
    }
  },
};
