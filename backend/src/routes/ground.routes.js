import { Router } from 'express';
import {
  createGround,
  getGroundById,
  listGrounds,
} from '../controllers/ground.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', listGrounds);
router.get('/:id', getGroundById);
router.post('/', requireAuth, createGround);

export default router;
