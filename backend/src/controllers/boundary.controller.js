import mongoose from 'mongoose';
import { isDbConnected } from '../config/db.js';
import BoundaryPreset from '../models/BoundaryPreset.js';
import Ground from '../models/Ground.js';
import {
  serializeBoundary,
  validateBoundaryPayload,
} from '../utils/boundaryAndRules.js';

function ensureDatabase(res) {
  if (!isDbConnected()) {
    res.status(503).json({
      error: 'Database is not connected. Set MONGODB_URI and restart the server.',
    });
    return false;
  }
  return true;
}

// Protected by requireAuth middleware in ground.routes.js.
export async function createBoundaryPreset(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid ground ID.' });
    }

    const { errors, sanitized } = validateBoundaryPayload(req.body);
    if (errors.length > 0) {
      return res.status(400).json({
        error: 'Validation failed.',
        details: errors,
      });
    }

    if (!ensureDatabase(res)) {
      return;
    }

    const ground = await Ground.findOne({ _id: id, status: 'approved' })
      .select('_id')
      .lean();
    if (!ground) {
      return res.status(404).json({ error: 'Ground not found.' });
    }

    const created = await BoundaryPreset.create({
      ground: ground._id,
      createdBy: req.user._id,
      ...sanitized,
      lastUsedAt: null,
      lastUsedBy: null,
    });

    const boundary = serializeBoundary({
      ...created.toObject(),
      createdBy: { name: req.user.name },
      lastUsedBy: null,
    });

    return res.status(201).json({ boundary });
  } catch (error) {
    if (error?.name === 'ValidationError') {
      return res.status(400).json({
        error: 'Validation failed.',
        details: Object.values(error.errors).map((err) => err.message),
      });
    }
    return next(error);
  }
}

// Protected by requireAuth middleware in boundary.routes.js.
export async function markBoundaryUsed(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid boundary ID.' });
    }

    if (!ensureDatabase(res)) {
      return;
    }

    const existing = await BoundaryPreset.findById(id)
      .select('_id ground')
      .lean();
    if (!existing) {
      return res.status(404).json({ error: 'Boundary preset not found.' });
    }

    const ground = await Ground.findOne({
      _id: existing.ground,
      status: 'approved',
    })
      .select('_id')
      .lean();
    if (!ground) {
      return res.status(404).json({ error: 'Ground not found.' });
    }

    const updated = await BoundaryPreset.findByIdAndUpdate(
      id,
      {
        $set: {
          lastUsedAt: new Date(),
          lastUsedBy: req.user._id,
        },
      },
      { new: true }
    )
      .populate('createdBy', 'name')
      .populate('lastUsedBy', 'name')
      .lean();

    return res.status(200).json({
      boundary: serializeBoundary(updated),
    });
  } catch (error) {
    return next(error);
  }
}
