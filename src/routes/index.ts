import { Router } from 'express';
import homepageRoutes from '../modules/homepage/homepage.routes';
import authRoutes from './auth.routes';
import categoryRoutes from '../modules/categories/category.routes';
import brandRoutes from '../modules/brands/brand.routes';
import productRoutes, { adminProductRouter } from '../modules/products/product.routes';
import customerRoutes from '../modules/customer/customer.routes';
import { cartRouter, wishlistRouter } from '../modules/cart/cart.routes';
import { couponRouter } from '../modules/coupons/coupon.routes';
import { checkoutRouter } from '../modules/checkout/checkout.routes';
import { adminOrderRouter, customerOrderRouter } from '../modules/orders/order.routes';
import { paymentRouter } from '../modules/payments/payment.routes';
import { publicProductReviewRouter, customerReviewRouter, adminReviewRouter } from '../modules/reviews/review.routes';
import { customerNotificationRouter, adminNotificationRouter } from '../modules/notifications/notification.routes';
import { customerLoyaltyRouter, adminLoyaltyRouter } from '../modules/loyalty/loyalty.routes';
import { shippingRouter } from '../modules/shipping/shipping.routes';
import { warehouseRouter } from '../modules/warehouse/warehouse.routes';
import { procurementRoutes } from '../modules/procurement/procurement.routes';
import taxRoutes from '../modules/tax/tax.routes';
import financeRoutes from '../modules/finance/finance.routes';
import analyticsRoutes from '../modules/analytics/analytics.routes';
import supportRoutes from '../modules/support/support.routes';
import { publicBannerRouter, adminBannerRouter } from '../modules/banners/banner.routes';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({ success: true, message: 'API is healthy', data: { status: 'ok' } });
});

router.use('/auth', authRoutes);
router.use('/homepage', homepageRoutes);
router.use('/banners', publicBannerRouter);
router.use('/categories', categoryRoutes);
router.use('/brands', brandRoutes);
router.use('/products', productRoutes);
router.use('/products/:productId/reviews', publicProductReviewRouter);
router.use('/admin/products', adminProductRouter);
router.use('/admin/banners', adminBannerRouter);
router.use('/admin/orders', adminOrderRouter);
router.use('/admin/reviews', adminReviewRouter);
router.use('/admin/notifications', adminNotificationRouter);
router.use('/admin/rewards', adminLoyaltyRouter);
router.use('/customer', customerRoutes);
router.use('/customer/orders', customerOrderRouter);
router.use('/customer/reviews', customerReviewRouter);
router.use('/customer/notifications', customerNotificationRouter);
router.use('/customer/rewards', customerLoyaltyRouter);
router.use('/cart', cartRouter);
router.use('/wishlist', wishlistRouter);
router.use('/coupons', couponRouter);
router.use('/checkout', checkoutRouter);
router.use('/payments', paymentRouter);
// Shipping routes
router.use('/shipping', shippingRouter);

// Warehouse routes
router.use('/admin', warehouseRouter);
router.use(procurementRoutes);

// Tax routes
router.use('/admin/tax', taxRoutes);

// Finance routes
router.use('/admin/finance', financeRoutes);

// Analytics routes
router.use('/admin/analytics', analyticsRoutes);

// Support & Helpdesk routes
router.use('/support', supportRoutes); // Contains both /api/support/... and /api/admin/support/... internally

export default router;
