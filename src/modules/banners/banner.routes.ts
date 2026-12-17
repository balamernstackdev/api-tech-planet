import express, { Router } from 'express';
import { bannerController } from './banner.controller';
import { requireAuth, requireRoles } from '../../middleware/authMiddleware';

export const publicBannerRouter = Router();
publicBannerRouter.get('/', bannerController.getPublicBanners);

export const adminBannerRouter = Router();
adminBannerRouter.use(requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN', 'MANAGER', 'STAFF'));

adminBannerRouter.get('/', bannerController.listAdminBanners);
adminBannerRouter.patch('/reorder', bannerController.reorderBanners);
adminBannerRouter.post('/upload', express.json({ limit: '10mb' }), bannerController.uploadImage);
adminBannerRouter.get('/:id', bannerController.getAdminBanner);
adminBannerRouter.post('/', bannerController.createBanner);
adminBannerRouter.patch('/:id', bannerController.updateBanner);
adminBannerRouter.post('/:id/duplicate', bannerController.duplicateBanner);
adminBannerRouter.delete('/:id', bannerController.deleteBanner);
