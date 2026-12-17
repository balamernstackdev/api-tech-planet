import { Router } from 'express';
import { CategoryController } from './category.controller';
import { validate } from '../../middleware/validate';
import { requireAuth, requirePermission } from '../../middleware/authMiddleware';
import { createCategorySchema, updateCategorySchema } from './category.validator';

const router = Router();
const controller = new CategoryController();

// Public
router.get('/', controller.getPublicCategories);
router.get('/mega-menu', controller.getMegaMenu);
router.get('/slug/:slug', controller.getBySlug);

// Admin
router.get('/admin', requireAuth, requirePermission('categories.read'), controller.getAdminCategories);
router.post('/', requireAuth, requirePermission('categories.create'), validate(createCategorySchema), controller.create);
router.patch('/:id', requireAuth, requirePermission('categories.update'), validate(updateCategorySchema), controller.update);
router.delete('/:id', requireAuth, requirePermission('categories.delete'), controller.delete);
router.post('/:id/image/generate', requireAuth, requirePermission('categories.update'), controller.generateImage);

export default router;
