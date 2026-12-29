import { Router } from 'express';
import {
  createGround,
  getGroundById,
  listGrounds,
} from '../controllers/ground.controller.js';

const router = Router();

router.get('/', listGrounds);
router.get('/:id', getGroundById);

// NOTE: Auth protection will be added in the auth step; this route is currently unprotected.
router.post('/', createGround);

export default router;
