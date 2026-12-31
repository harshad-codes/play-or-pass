import mongoose from 'mongoose';
import { isDbConnected } from '../config/db.js';
import Confirmation from '../models/Confirmation.js';
import Ground from '../models/Ground.js';
import GroundRule from '../models/GroundRule.js';
import RuleVote from '../models/RuleVote.js';
import StatusReport from '../models/StatusReport.js';
import {
  ADMIN_GROUND_STATUS_FILTERS,
  checkHideEligibility,
  findDuplicateWarning,
  serializeAdminGround,
  validateHidePayload,
  validateReviewPayload,
} from '../utils/adminHelpers.js';

function ensureDatabase(res) {
  if (!isDbConnected()) {
    res.status(503).json({
      error: 'Database is not connected. Set MONGODB_URI and restart the server.',
    });
    return false;
  }
  return true;
}

export async function getAdminSummary(_req, res, next) {
  try {
    if (!ensureDatabase(res)) {
      return;
    }

    const [pending, approved, rejected, totalRules, totalReports] =
      await Promise.all([
        Ground.countDocuments({ status: 'pending' }),
        Ground.countDocuments({ status: 'approved' }),
        Ground.countDocuments({ status: 'rejected' }),
        GroundRule.countDocuments(),
        StatusReport.countDocuments(),
      ]);

    res.set('Cache-Control', 'no-store');
    return res.status(200).json({
      pending,
      approved,
      rejected,
      totalRules,
      totalReports,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listAdminGrounds(req, res, next) {
  try {
    const rawStatus =
      req.query.status !== undefined
        ? String(req.query.status).trim()
        : 'pending';

    if (!ADMIN_GROUND_STATUS_FILTERS.includes(rawStatus)) {
      return res.status(400).json({
        error: `Invalid status filter. Must be one of: ${ADMIN_GROUND_STATUS_FILTERS.join(', ')}.`,
      });
    }

    if (!ensureDatabase(res)) {
      return;
    }

    const filter = rawStatus === 'all' ? {} : { status: rawStatus };

    // Load candidate pool once to compute duplicate warnings without N+1 queries.
    const [grounds, poolGrounds] = await Promise.all([
      Ground.find(filter)
        .sort({ createdAt: -1 })
        .populate('submittedBy', 'name')
        .populate('reviewedBy', 'name')
        .lean(),
      Ground.find({ status: { $in: ['approved', 'pending'] } })
        .select('_id name location status')
        .lean(),
    ]);

    const serialized = grounds.map((ground) =>
      serializeAdminGround(ground, findDuplicateWarning(ground, poolGrounds))
    );

    res.set('Cache-Control', 'no-store');
    return res.status(200).json({
      status: rawStatus,
      count: serialized.length,
      grounds: serialized,
    });
  } catch (error) {
    return next(error);
  }
}

export async function reviewGround(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid ground ID.' });
    }

    const { errors, sanitized } = validateReviewPayload(req.body);
    if (errors.length > 0) {
      return res.status(400).json({
        error: 'Validation failed.',
        details: errors,
      });
    }

    if (!ensureDatabase(res)) {
      return;
    }

    const ground = await Ground.findById(id);
    if (!ground) {
      return res.status(404).json({ error: 'Ground not found.' });
    }

    if (ground.status !== 'pending') {
      return res.status(409).json({
        error: `Only pending grounds can be reviewed. This ground is already ${ground.status}.`,
      });
    }

    if (sanitized.action === 'approve') {
      ground.status = 'approved';
      ground.reviewedBy = req.user._id;
      ground.reviewedAt = new Date();
      ground.rejectionReason = '';
      if (sanitized.accessType) {
        ground.accessType = sanitized.accessType;
      }
    } else {
      ground.status = 'rejected';
      ground.reviewedBy = req.user._id;
      ground.reviewedAt = new Date();
      ground.rejectionReason = sanitized.rejectionReason;
    }

    await ground.save();
    await ground.populate([
      { path: 'submittedBy', select: 'name' },
      { path: 'reviewedBy', select: 'name' },
    ]);

    const poolGrounds = await Ground.find({
      status: { $in: ['approved', 'pending'] },
    })
      .select('_id name location status')
      .lean();

    const groundObj = ground.toObject();
    return res.status(200).json({
      ground: serializeAdminGround(
        groundObj,
        findDuplicateWarning(groundObj, poolGrounds)
      ),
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

export async function hideGround(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid ground ID.' });
    }

    const { errors, sanitized } = validateHidePayload(req.body);
    if (errors.length > 0) {
      return res.status(400).json({
        error: 'Validation failed.',
        details: errors,
      });
    }

    if (!ensureDatabase(res)) {
      return;
    }

    const ground = await Ground.findById(id);
    if (!ground) {
      return res.status(404).json({ error: 'Ground not found.' });
    }

    const eligibility = checkHideEligibility(ground);
    if (!eligibility.ok) {
      return res.status(eligibility.status).json({ error: eligibility.error });
    }

    ground.status = 'rejected';
    ground.rejectionReason = sanitized.rejectionReason;
    ground.reviewedBy = req.user._id;
    ground.reviewedAt = new Date();

    await ground.save();
    await ground.populate([
      { path: 'submittedBy', select: 'name' },
      { path: 'reviewedBy', select: 'name' },
    ]);

    const poolGrounds = await Ground.find({
      status: { $in: ['approved', 'pending'] },
    })
      .select('_id name location status')
      .lean();

    const groundObj = ground.toObject();
    return res.status(200).json({
      ground: serializeAdminGround(
        groundObj,
        findDuplicateWarning(groundObj, poolGrounds)
      ),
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

export async function deleteRule(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid rule ID.' });
    }

    if (!ensureDatabase(res)) {
      return;
    }

    const deleted = await GroundRule.findByIdAndDelete(id).lean();
    if (!deleted) {
      return res.status(404).json({ error: 'Rule not found.' });
    }

    await RuleVote.deleteMany({ rule: deleted._id });

    return res.status(200).json({ deleted: true });
  } catch (error) {
    return next(error);
  }
}

export async function deleteReport(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid report ID.' });
    }

    if (!ensureDatabase(res)) {
      return;
    }

    const deleted = await StatusReport.findByIdAndDelete(id).lean();
    if (!deleted) {
      return res.status(404).json({ error: 'Report not found.' });
    }

    await Confirmation.deleteMany({ report: deleted._id });

    return res.status(200).json({ deleted: true });
  } catch (error) {
    return next(error);
  }
}
