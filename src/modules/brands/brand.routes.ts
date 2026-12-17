import { Router } from 'express';
import { BrandController } from './brand.controller';
import { validate } from '../../middleware/validate';
import { requireAuth, requirePermission } from '../../middleware/authMiddleware';
import { createBrandSchema, updateBrandSchema } from './brand.validator';

const router = Router();
const controller = new BrandController();

// Public
router.get('/', controller.getPublicBrands);
router.get('/slug/:slug', controller.getBySlug);

// Admin
router.get('/admin', requireAuth, requirePermission('brands.read'), controller.getAdminBrands);
router.post('/', requireAuth, requirePermission('brands.create'), validate(createBrandSchema), controller.create);
router.patch('/:id', requireAuth, requirePermission('brands.update'), validate(updateBrandSchema), controller.update);
router.delete('/:id', requireAuth, requirePermission('brands.delete'), controller.delete);
router.post('/:id/banner/generate', requireAuth, requirePermission('brands.update'), controller.generateBanner);

export default router;
