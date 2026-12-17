import { Router } from 'express';
import { requireAuth } from '../../middleware/authMiddleware';
import { requireRoles } from '../../middleware/authMiddleware';
import { AccountService } from './account.service';
import { JournalService } from './journal.service';
import { LedgerService } from './ledger.service';
import { FinancialPeriodService } from './period.service';

const router = Router();

// --- ACCOUNTS ---
router.get('/accounts', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN'), async (req, res, next) => {
  try {
    const accounts = await AccountService.getAccounts(req.query);
    res.json({ success: true, data: accounts });
  } catch (e) { next(e); }
});

router.post('/accounts', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN'), async (req, res, next) => {
  try {
    const account = await AccountService.createAccount(req.body);
    res.json({ success: true, data: account });
  } catch (e) { next(e); }
});

router.patch('/accounts/:id', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN'), async (req, res, next) => {
  try {
    const account = await AccountService.updateAccount(String(req.params.id), req.body);
    res.json({ success: true, data: account });
  } catch (e) { next(e); }
});

// --- JOURNALS ---
router.get('/journal-entries', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN'), async (req, res, next) => {
  try {
    const entries = await JournalService.getJournalEntries(req.query);
    res.json({ success: true, data: entries });
  } catch (e) { next(e); }
});

router.post('/journal-entries', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN'), async (req, res, next) => {
  try {
    const entry = await JournalService.postJournalEntry({
      ...req.body,
      createdBy: req.user?.id
    });
    res.json({ success: true, data: entry });
  } catch (e) { next(e); }
});

// --- REPORTS / LEDGER ---
router.get('/reports/trial-balance', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN'), async (_req, res, next) => {
  try {
    const tb = await LedgerService.getTrialBalance();
    res.json({ success: true, data: tb });
  } catch (e) { next(e); }
});

router.get('/reports/profit-loss', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN'), async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    const sDate = startDate ? new Date(startDate as string) : new Date(new Date().getFullYear(), 0, 1);
    const eDate = endDate ? new Date(endDate as string) : new Date();
    const pl = await LedgerService.getProfitAndLoss(sDate, eDate);
    res.json({ success: true, data: pl });
  } catch (e) { next(e); }
});

// --- PERIODS ---
router.get('/periods', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN'), async (_req, res, next) => {
  try {
    const periods = await FinancialPeriodService.getPeriods();
    res.json({ success: true, data: periods });
  } catch (e) { next(e); }
});

router.post('/periods', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN'), async (req, res, next) => {
  try {
    const period = await FinancialPeriodService.createPeriod(req.body);
    res.json({ success: true, data: period });
  } catch (e) { next(e); }
});

export default router;
