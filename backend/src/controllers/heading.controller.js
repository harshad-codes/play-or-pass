import mongoose from 'mongoose';
import { isDbConnected } from '../config/db.js';
import Ground from '../models/Ground.js';
import HeadingIntent, {
  ALLOWED_ARRIVAL_MINUTES,
} from '../models/HeadingIntent.js';
import {
  computeHeadingDates,
  getGroundHeadingSummary,
  isHeadingIntentActive,
  isValidArrivalMinutes,
  serializeHeadingIntent,
} from '../utils/headingSummary.js';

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
export async function upsertHeadingIntent(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid ground ID.' });
    }

    const { arrivalInMinutes } = req.body ?? {};
    if (!isValidArrivalMinutes(arrivalInMinutes)) {
      return res.status(400).json({
        error: 'Validation failed.',
        details: [
          `arrivalInMinutes is required and must be one of: ${ALLOWED_ARRIVAL_MINUTES.join(', ')}.`,
        ],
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

    const now = new Date();
    const { expectedArrivalAt, expiresAt } = computeHeadingDates(
      arrivalInMinutes,
      now
    );

    const existing = await HeadingIntent.findOne({
      ground: ground._id,
      user: req.user._id,
      cancelledAt: null,
    }).lean();

    const wasActive = Boolean(existing && isHeadingIntentActive(existing, now));

    let intent;
    try {
      intent = await HeadingIntent.findOneAndUpdate(
        {
          ground: ground._id,
          user: req.user._id,
          cancelledAt: null,
        },
        {
          $set: {
            expectedArrivalAt,
            expiresAt,
            cancelledAt: null,
          },
        },
        {
          upsert: true,
          new: true,
          runValidators: true,
        }
      ).lean();
    } catch (error) {
      // Handle rare concurrent upsert race cleanly on the unique partial index.
      if (error?.code === 11000) {
        intent = await HeadingIntent.findOneAndUpdate(
          {
            ground: ground._id,
            user: req.user._id,
            cancelledAt: null,
          },
          {
            $set: {
              expectedArrivalAt,
              expiresAt,
            },
          },
          {
            new: true,
            runValidators: true,
          }
        ).lean();
      } else {
        throw error;
      }
    }

    const headingSummary = await getGroundHeadingSummary(ground._id, now);

    return res.status(wasActive ? 200 : 201).json({
      intent: serializeHeadingIntent(intent, now),
      headingSummary,
    });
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

// Protected by requireAuth middleware in ground.routes.js.
// Returns 404 when the user has no active non-expired intent for this ground.
export async function cancelMyHeadingIntent(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid ground ID.' });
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

    const now = new Date();
    const cancelled = await HeadingIntent.findOneAndUpdate(
      {
        ground: ground._id,
        user: req.user._id,
        cancelledAt: null,
        expiresAt: { $gt: now },
      },
      {
        $set: {
          cancelledAt: now,
        },
      },
      {
        new: true,
      }
    ).lean();

    if (!cancelled) {
      return res.status(404).json({
        error: 'No active heading-there intent found for this ground.',
      });
    }

    const headingSummary = await getGroundHeadingSummary(ground._id, now);

    return res.status(200).json({
      cancelled: true,
      headingSummary,
    });
  } catch (error) {
    return next(error);
  }
}
