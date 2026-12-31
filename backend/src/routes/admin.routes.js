import { Router } from 'express';
import {
  deleteReport,
  deleteRule,
  getAdminSummary,
  hideGround,
  listAdminGrounds,
  reviewGround,
} from '../controllers/admin.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

// Every admin route requires a valid Bearer token and role === 'admin'.
router.use(requireAuth, requireRole('admin'));

router.get('/summary', getAdminSummary);
router.get('/grounds', listAdminGrounds);
router.patch('/grounds/:id/review', reviewGround);
router.patch('/grounds/:id/hide', hideGround);
router.delete('/rules/:id', deleteRule);
router.delete('/reports/:id', deleteReport);

export default router;
