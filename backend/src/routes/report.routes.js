import { Router } from 'express';
import { upsertReportConfirmation } from '../controllers/report.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/:id/confirmations', requireAuth, upsertReportConfirmation);

export default router;
