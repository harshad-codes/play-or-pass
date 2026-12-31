import mongoose from 'mongoose';
import { isDbConnected } from '../config/db.js';
import Ground from '../models/Ground.js';
import GroundRule from '../models/GroundRule.js';
import RuleVote, { RULE_VOTE_TYPES } from '../models/RuleVote.js';
import {
  getRuleVoteCountsByRuleIds,
  serializeRule,
  validateRulePayload,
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
export async function createGroundRule(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid ground ID.' });
    }

    const { errors, sanitized } = validateRulePayload(req.body);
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

    const created = await GroundRule.create({
      ground: ground._id,
      createdBy: req.user._id,
      ...sanitized,
    });

    const rule = serializeRule(
      {
        ...created.toObject(),
        createdBy: { name: req.user.name },
      },
      { confirmations: 0, disputes: 0 }
    );

    return res.status(201).json({ rule });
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

// Protected by requireAuth middleware in rule.routes.js.
export async function voteOnRule(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid rule ID.' });
    }

    const { type } = req.body ?? {};
    if (typeof type !== 'string' || !RULE_VOTE_TYPES.includes(type)) {
      return res.status(400).json({
        error: 'Validation failed.',
        details: [`type must be one of: ${RULE_VOTE_TYPES.join(', ')}.`],
      });
    }

    if (!ensureDatabase(res)) {
      return;
    }

    const ruleDoc = await GroundRule.findById(id)
      .populate('createdBy', 'name')
      .lean();
    if (!ruleDoc) {
      return res.status(404).json({ error: 'Rule not found.' });
    }

    const ground = await Ground.findOne({
      _id: ruleDoc.ground,
      status: 'approved',
    })
      .select('_id')
      .lean();
    if (!ground) {
      return res.status(404).json({ error: 'Ground not found.' });
    }

    const ownerId =
      typeof ruleDoc.createdBy === 'object' && ruleDoc.createdBy?._id
        ? ruleDoc.createdBy._id
        : ruleDoc.createdBy;
    if (String(ownerId) === String(req.user._id)) {
      return res.status(400).json({
        error: 'You cannot confirm or dispute your own rule.',
      });
    }

    await RuleVote.findOneAndUpdate(
      { rule: ruleDoc._id, user: req.user._id },
      { $set: { type } },
      { upsert: true, new: true, runValidators: true }
    );

    const countsMap = await getRuleVoteCountsByRuleIds([ruleDoc._id]);
    const counts = countsMap.get(String(ruleDoc._id)) ?? {
      confirmations: 0,
      disputes: 0,
    };

    return res.status(200).json({
      rule: serializeRule(ruleDoc, counts),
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
