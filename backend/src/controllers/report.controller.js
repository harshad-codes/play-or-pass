import mongoose from 'mongoose';
import { isDbConnected } from '../config/db.js';
import Confirmation, { CONFIRMATION_TYPES } from '../models/Confirmation.js';
import Ground from '../models/Ground.js';
import StatusReport, {
  CONDITION_EXPIRY_MS,
  CONDITION_TYPES,
  CROWD_EXPIRY_MS,
  CROWD_TYPES,
  MAX_NOTE_LENGTH,
} from '../models/StatusReport.js';
import {
  getGroundLiveSummary,
  getVoteCountsByReportIds,
  serializeReport,
} from '../utils/liveSummary.js';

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
export async function createGroundReport(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid ground ID.' });
    }

    const { condition, crowd, note } = req.body ?? {};
    const errors = [];

    if (typeof condition !== 'string' || !CONDITION_TYPES.includes(condition)) {
      errors.push(
        `condition is required and must be one of: ${CONDITION_TYPES.join(', ')}.`
      );
    }

    if (typeof crowd !== 'string' || !CROWD_TYPES.includes(crowd)) {
      errors.push(
        `crowd is required and must be one of: ${CROWD_TYPES.join(', ')}.`
      );
    }

    let trimmedNote = '';
    if (note !== undefined && note !== null) {
      if (typeof note !== 'string') {
        errors.push('note must be a string if provided.');
      } else {
        trimmedNote = note.trim();
        if (trimmedNote.length > MAX_NOTE_LENGTH) {
          errors.push(`note must be at most ${MAX_NOTE_LENGTH} characters.`);
        }
      }
    }

    if (errors.length > 0) {
      return res.status(400).json({
        error: 'Validation failed.',
        details: errors,
      });
    }

    if (!ensureDatabase(res)) {
      return;
    }

    // Only approved grounds can accept status reports.
    const ground = await Ground.findOne({ _id: id, status: 'approved' })
      .select('_id')
      .lean();
    if (!ground) {
      return res.status(404).json({ error: 'Ground not found.' });
    }

    const now = new Date();
    const conditionExpiresAt = new Date(now.getTime() + CONDITION_EXPIRY_MS);
    const crowdExpiresAt = new Date(now.getTime() + CROWD_EXPIRY_MS);

    const created = await StatusReport.create({
      ground: ground._id,
      reportedBy: req.user._id,
      condition,
      crowd,
      note: trimmedNote,
      conditionExpiresAt,
      crowdExpiresAt,
    });

    const liveSummary = await getGroundLiveSummary(ground._id, now);
    const serialized = serializeReport(
      {
        ...created.toObject(),
        reportedBy: { name: req.user.name },
      },
      { confirmations: 0, disputes: 0 },
      now
    );

    return res.status(201).json({
      report: serialized,
      liveSummary,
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

// Protected by requireAuth middleware in report.routes.js.
export async function upsertReportConfirmation(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid report ID.' });
    }

    const { type } = req.body ?? {};
    if (typeof type !== 'string' || !CONFIRMATION_TYPES.includes(type)) {
      return res.status(400).json({
        error: `Validation failed.`,
        details: [`type must be one of: ${CONFIRMATION_TYPES.join(', ')}.`],
      });
    }

    if (!ensureDatabase(res)) {
      return;
    }

    const report = await StatusReport.findById(id)
      .select('_id ground reportedBy')
      .lean();
    if (!report) {
      return res.status(404).json({ error: 'Report not found.' });
    }

    const ground = await Ground.findOne({
      _id: report.ground,
      status: 'approved',
    })
      .select('_id')
      .lean();
    if (!ground) {
      return res.status(404).json({ error: 'Ground not found.' });
    }

    if (String(report.reportedBy) === String(req.user._id)) {
      return res.status(400).json({
        error: 'You cannot confirm or dispute your own report.',
      });
    }

    await Confirmation.findOneAndUpdate(
      { report: report._id, user: req.user._id },
      { $set: { type } },
      { upsert: true, new: true, runValidators: true }
    );

    const now = new Date();
    const [countsMap, liveSummary] = await Promise.all([
      getVoteCountsByReportIds([report._id]),
      getGroundLiveSummary(report.ground, now),
    ]);
    const counts = countsMap.get(String(report._id)) ?? {
      confirmations: 0,
      disputes: 0,
    };

    return res.status(200).json({
      reportId: String(report._id),
      type,
      confirmations: counts.confirmations,
      disputes: counts.disputes,
      liveSummary,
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
