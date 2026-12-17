import { Router } from 'express';
import { PaymentController } from './payment.controller';
import { requireAuth } from '../../middleware/authMiddleware';

const router = Router();
const controller = new PaymentController();

router.post('/create', requireAuth, controller.createPayment);
router.post('/webhook', controller.webhook); // Webhooks are usually public and authenticated via signature

export const paymentRouter = router;
