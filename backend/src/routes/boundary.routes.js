import { Router } from 'express';
import { markBoundaryUsed } from '../controllers/boundary.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/:id/use', requireAuth, markBoundaryUsed);

export default router;
