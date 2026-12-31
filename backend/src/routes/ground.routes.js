import { Router } from 'express';
import {
  createGround,
  getGroundById,
  listGrounds,
} from '../controllers/ground.controller.js';
import {
  cancelMyHeadingIntent,
  upsertHeadingIntent,
} from '../controllers/heading.controller.js';
import { createGroundReport } from '../controllers/report.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', listGrounds);
router.get('/:id', getGroundById);
router.post('/', requireAuth, createGround);
router.post('/:id/reports', requireAuth, createGroundReport);
router.post('/:id/heading-intents', requireAuth, upsertHeadingIntent);
router.delete('/:id/heading-intents/me', requireAuth, cancelMyHeadingIntent);

export default router;
