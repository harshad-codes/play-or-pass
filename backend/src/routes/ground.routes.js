import { Router } from 'express';
import { getGroundAlternatives } from '../controllers/alternatives.controller.js';
import { createBoundaryPreset } from '../controllers/boundary.controller.js';
import {
  createGround,
  getGroundById,
  listGrounds,
} from '../controllers/ground.controller.js';
import {
  cancelMyHeadingIntent,
  upsertHeadingIntent,
} from '../controllers/heading.controller.js';
import { getGroundInsights } from '../controllers/insights.controller.js';
import { createGroundReport } from '../controllers/report.controller.js';
import { createGroundRule } from '../controllers/rule.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', listGrounds);
router.get('/:id/alternatives', getGroundAlternatives);
router.get('/:id/insights', getGroundInsights);
router.get('/:id', getGroundById);
router.post('/', requireAuth, createGround);
router.post('/:id/reports', requireAuth, createGroundReport);
router.post('/:id/heading-intents', requireAuth, upsertHeadingIntent);
router.delete('/:id/heading-intents/me', requireAuth, cancelMyHeadingIntent);
router.post('/:id/boundaries', requireAuth, createBoundaryPreset);
router.post('/:id/rules', requireAuth, createGroundRule);

export default router;
