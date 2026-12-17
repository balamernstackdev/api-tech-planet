import { Router } from 'express';
import { requireAuth, requireRoles } from '../../middleware/authMiddleware';
import { TaxService } from './tax.service';
import { InvoiceService } from './invoice.service';
import { CreditNoteService } from './creditNote.service';

const router = Router();

// --- TAX RATES ---
router.get('/rates', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN', 'STAFF', 'MANAGER'), async (req, res, next) => {
  try {
    const rates = await TaxService.getTaxRates(req.query);
    res.json({ success: true, data: rates });
  } catch (e) { next(e); }
});

router.post('/rates', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN'), async (req, res, next) => {
  try {
    const rate = await TaxService.createTaxRate({
      ...req.body,
      effectiveFrom: new Date(req.body.effectiveFrom)
    });
    res.json({ success: true, data: rate });
  } catch (e) { next(e); }
});

router.put('/rates/:id', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN'), async (req, res, next) => {
  try {
    const rate = await TaxService.updateTaxRate(String(req.params.id), req.body);
    res.json({ success: true, data: rate });
  } catch (e) { next(e); }
});

router.delete('/rates/:id', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN'), async (req, res, next) => {
  try {
    const rate = await TaxService.deactivateTaxRate(String(req.params.id));
    res.json({ success: true, data: rate });
  } catch (e) { next(e); }
});

// --- HSN / SAC CODES ---
router.get('/hsn', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN', 'STAFF', 'MANAGER'), async (req, res, next) => {
  try {
    const codes = await TaxService.getHsnSacCodes(req.query);
    res.json({ success: true, data: codes });
  } catch (e) { next(e); }
});

router.post('/hsn', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN'), async (req, res, next) => {
  try {
    const code = await TaxService.createHsnSacCode(req.body);
    res.json({ success: true, data: code });
  } catch (e) { next(e); }
});

router.put('/hsn/:id', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN'), async (req, res, next) => {
  try {
    const code = await TaxService.updateHsnSacCode(String(req.params.id), req.body);
    res.json({ success: true, data: code });
  } catch (e) { next(e); }
});

// --- INVOICES ---
router.get('/invoices', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN', 'STAFF', 'MANAGER'), async (req, res, next) => {
  try {
    const invoices = await InvoiceService.getInvoices(req.query);
    res.json({ success: true, data: invoices });
  } catch (e) { next(e); }
});

router.get('/invoices/:id', requireAuth, async (req, res, next) => {
  try {
    const invoice = await InvoiceService.getInvoiceById(String(req.params.id));
    // basic access control (customer vs admin) could be checked here
    res.json({ success: true, data: invoice });
  } catch (e) { next(e); }
});

// --- CREDIT NOTES ---
router.get('/credit-notes', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN', 'MANAGER'), async (_req, res, next) => {
  try {
    const notes = await CreditNoteService.getCreditNotes();
    res.json({ success: true, data: notes });
  } catch (e) { next(e); }
});

router.post('/credit-notes', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN'), async (req, res, next) => {
  try {
    const note = await CreditNoteService.createCreditNote(req.body);
    res.json({ success: true, data: note });
  } catch (e) { next(e); }
});

export default router;
