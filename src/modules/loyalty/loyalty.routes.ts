import { Router } from 'express';
import { requireAuth, requireRoles } from '../../middleware/authMiddleware';
import { LoyaltyService } from './loyalty.service';
import { AppError } from '../../utils/AppError';

export const customerLoyaltyRouter = Router();
export const adminLoyaltyRouter = Router();

const service = new LoyaltyService();

// ================= CUSTOMER ROUTES ================= //
customerLoyaltyRouter.use(requireAuth);

customerLoyaltyRouter.get('/balance', async (req, res, next) => {
  try {
    const balance = await service.getBalance(req.user!.id);
    res.json({ success: true, data: balance });
  } catch (error) {
    next(error);
  }
});

customerLoyaltyRouter.get('/transactions', async (req, res, next) => {
  try {
    const transactions = await service.getTransactions(req.user!.id, req.query);
    res.json({ success: true, data: transactions });
  } catch (error) {
    next(error);
  }
});

customerLoyaltyRouter.get('/rules', async (_req, res, next) => {
  try {
    const rules = await service.getActiveRules();
    res.json({ success: true, data: rules });
  } catch (error) {
    next(error);
  }
});

// ================= ADMIN ROUTES ================= //
adminLoyaltyRouter.use(requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN', 'MANAGER'));

adminLoyaltyRouter.post('/customers/:id/adjust', async (req, res, next) => {
  try {
    const { points, reason } = req.body;
    if (typeof points !== 'number' || !reason) {
      throw new AppError('Points and reason are required', 400);
    }
    
    // In a real app we'd need admin logging. The loyalty service tracks description.
    let balanceAfter;
    if (points > 0) {
      balanceAfter = await service.awardPoints(req.params.id, points, 'ADJUSTMENT', 'MANUAL', reason);
    } else {
      balanceAfter = await service.reversePoints(req.params.id, Math.abs(points), 'ADJUSTMENT', 'MANUAL', reason);
    }
    
    res.json({ success: true, data: { balanceAfter } });
  } catch (error) {
    next(error);
  }
});
