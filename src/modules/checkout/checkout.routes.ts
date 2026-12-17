import { Router } from 'express';
import { CheckoutController } from './checkout.controller';
import { requireAuth } from '../../middleware/authMiddleware';

const router = Router();
const controller = new CheckoutController();

router.post('/validate', requireAuth, controller.validateCheckout);

export const checkoutRouter = router;
