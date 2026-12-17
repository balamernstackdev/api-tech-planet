import { Router } from 'express';
import { CouponController } from './coupon.controller';
import { requireAuth, requirePermission } from '../../middleware/authMiddleware';

const router = Router();
const controller = new CouponController();

// Admin routes
router.get('/', requireAuth, requirePermission('coupons.read'), controller.getCoupons);
router.post('/', requireAuth, requirePermission('coupons.create'), controller.createCoupon);
router.get('/:id', requireAuth, requirePermission('coupons.read'), controller.getCoupon);
router.patch('/:id', requireAuth, requirePermission('coupons.update'), controller.updateCoupon);
router.delete('/:id', requireAuth, requirePermission('coupons.delete'), controller.deleteCoupon);

export const couponRouter = router;
