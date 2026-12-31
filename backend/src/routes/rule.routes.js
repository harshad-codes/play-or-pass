import { Router } from 'express';
import { voteOnRule } from '../controllers/rule.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/:id/votes', requireAuth, voteOnRule);

export default router;
