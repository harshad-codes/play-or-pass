import mongoose from 'mongoose';
import BoundaryPreset, {
  MAX_BOUNDARY_DESCRIPTION_LENGTH,
  MAX_BOUNDARY_NAME_LENGTH,
  MAX_LANDMARKS,
  MAX_LANDMARK_LENGTH,
  MAX_POLYGON_POINTS,
  MIN_POLYGON_POINTS,
  PRESET_TYPES,
  isValidPolygonPoint,
} from '../models/BoundaryPreset.js';
import GroundRule, {
  MAX_RULE_TEXT_LENGTH,
  RULE_CATEGORIES,
  RULE_TAGS,
} from '../models/GroundRule.js';
import RuleVote from '../models/RuleVote.js';

export const BOUNDARIES_LIMIT = 10;
export const RULES_LIMIT = 20;

export function validateBoundaryPayload(body) {
  const { name, presetType, description, landmarks, polygonPoints } = body ?? {};
  const errors = [];

  const trimmedName = typeof name === 'string' ? name.trim() : '';
  if (!trimmedName) {
    errors.push('name is required and must be a non-empty string.');
  } else if (trimmedName.length > MAX_BOUNDARY_NAME_LENGTH) {
    errors.push(`name must be at most ${MAX_BOUNDARY_NAME_LENGTH} characters.`);
  }

  if (typeof presetType !== 'string' || !PRESET_TYPES.includes(presetType)) {
    errors.push(
      `presetType is required and must be one of: ${PRESET_TYPES.join(', ')}.`
    );
  }

  let trimmedDescription = '';
  if (description !== undefined && description !== null) {
    if (typeof description !== 'string') {
      errors.push('description must be a string if provided.');
    } else {
      trimmedDescription = description.trim();
      if (trimmedDescription.length > MAX_BOUNDARY_DESCRIPTION_LENGTH) {
        errors.push(
          `description must be at most ${MAX_BOUNDARY_DESCRIPTION_LENGTH} characters.`
        );
      }
    }
  }

  let sanitizedLandmarks = [];
  if (landmarks !== undefined && landmarks !== null) {
    if (!Array.isArray(landmarks)) {
      errors.push('landmarks must be an array of strings.');
    } else if (!landmarks.every((item) => typeof item === 'string')) {
      errors.push('Each landmark must be a string.');
    } else {
      sanitizedLandmarks = landmarks
        .map((item) => item.trim())
        .filter(Boolean);

      if (sanitizedLandmarks.length > MAX_LANDMARKS) {
        errors.push(`landmarks must contain at most ${MAX_LANDMARKS} items.`);
      }

      if (
        sanitizedLandmarks.some((item) => item.length > MAX_LANDMARK_LENGTH)
      ) {
        errors.push(
          `Each landmark must be at most ${MAX_LANDMARK_LENGTH} characters.`
        );
      }
    }
  }

  let sanitizedPoints = [];
  if (polygonPoints !== undefined && polygonPoints !== null) {
    if (!Array.isArray(polygonPoints)) {
      errors.push('polygonPoints must be an array of { x, y } points.');
    } else if (polygonPoints.length > 0) {
      if (
        polygonPoints.length < MIN_POLYGON_POINTS ||
        polygonPoints.length > MAX_POLYGON_POINTS
      ) {
        errors.push(
          `polygonPoints must be empty or contain between ${MIN_POLYGON_POINTS} and ${MAX_POLYGON_POINTS} points.`
        );
      } else if (!polygonPoints.every(isValidPolygonPoint)) {
        errors.push(
          'Each polygon point must have finite numeric x and y values between 0 and 100.'
        );
      } else {
        sanitizedPoints = polygonPoints.map((pt) => ({
          x: Number(pt.x.toFixed(2)),
          y: Number(pt.y.toFixed(2)),
        }));
      }
    }
  }

  return {
    errors,
    sanitized: {
      name: trimmedName,
      presetType,
      description: trimmedDescription,
      landmarks: sanitizedLandmarks,
      polygonPoints: sanitizedPoints,
    },
  };
}

export function validateRulePayload(body) {
  const { category, tag, text } = body ?? {};
  const errors = [];

  if (typeof category !== 'string' || !RULE_CATEGORIES.includes(category)) {
    errors.push(
      `category is required and must be one of: ${RULE_CATEGORIES.join(', ')}.`
    );
  }

  let normalizedTag = null;
  if (tag !== undefined && tag !== null && String(tag).trim() !== '') {
    if (typeof tag !== 'string' || !RULE_TAGS.includes(tag.trim())) {
      errors.push(`tag must be one of: ${RULE_TAGS.join(', ')}.`);
    } else {
      normalizedTag = tag.trim();
    }
  }

  const trimmedText = typeof text === 'string' ? text.trim() : '';
  if (!trimmedText) {
    errors.push('text is required and must be a non-empty string.');
  } else if (trimmedText.length > MAX_RULE_TEXT_LENGTH) {
    errors.push(`text must be at most ${MAX_RULE_TEXT_LENGTH} characters.`);
  }

  return {
    errors,
    sanitized: {
      category,
      tag: normalizedTag,
      text: trimmedText,
    },
  };
}

export function sortBoundariesByLastUsed(boundaries) {
  if (!Array.isArray(boundaries)) {
    return [];
  }

  return [...boundaries].sort((a, b) => {
    const aUsed = a.lastUsedAt ? new Date(a.lastUsedAt).getTime() : 0;
    const bUsed = b.lastUsedAt ? new Date(b.lastUsedAt).getTime() : 0;

    if (aUsed !== bUsed) {
      return bUsed - aUsed;
    }

    const aCreated = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const bCreated = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return bCreated - aCreated;
  });
}

export function pickLastUsedBoundary(boundaries) {
  const sorted = sortBoundariesByLastUsed(boundaries);
  const first = sorted[0] ?? null;
  if (!first || !first.lastUsedAt) {
    return null;
  }
  return first;
}

export function serializeBoundary(doc) {
  const creatorName =
    typeof doc.createdBy === 'object' && doc.createdBy?.name
      ? doc.createdBy.name
      : 'Local player';

  const lastUsedByName =
    typeof doc.lastUsedBy === 'object' && doc.lastUsedBy?.name
      ? doc.lastUsedBy.name
      : null;

  return {
    _id: String(doc._id),
    ground: String(doc.ground),
    name: doc.name,
    presetType: doc.presetType,
    description: doc.description || '',
    landmarks: Array.isArray(doc.landmarks) ? doc.landmarks : [],
    polygonPoints: Array.isArray(doc.polygonPoints)
      ? doc.polygonPoints.map((pt) => ({ x: pt.x, y: pt.y }))
      : [],
    createdBy: {
      name: creatorName,
    },
    lastUsedAt: doc.lastUsedAt ? new Date(doc.lastUsedAt).toISOString() : null,
    lastUsedBy: lastUsedByName ? { name: lastUsedByName } : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  };
}

export function serializeRule(doc, counts) {
  const creatorName =
    typeof doc.createdBy === 'object' && doc.createdBy?.name
      ? doc.createdBy.name
      : 'Local player';

  return {
    _id: String(doc._id),
    ground: String(doc.ground),
    category: doc.category,
    tag: doc.tag || null,
    text: doc.text,
    createdBy: {
      name: creatorName,
    },
    confirmations: counts?.confirmations ?? 0,
    disputes: counts?.disputes ?? 0,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  };
}

export async function getRuleVoteCountsByRuleIds(ruleIds) {
  const countsMap = new Map();
  if (!Array.isArray(ruleIds) || ruleIds.length === 0) {
    return countsMap;
  }

  const uniqueIds = [];
  const seen = new Set();
  for (const id of ruleIds) {
    const key = String(id);
    if (!seen.has(key) && mongoose.isValidObjectId(key)) {
      seen.add(key);
      uniqueIds.push(new mongoose.Types.ObjectId(key));
    }
  }

  if (uniqueIds.length === 0) {
    return countsMap;
  }

  const rows = await RuleVote.aggregate([
    { $match: { rule: { $in: uniqueIds } } },
    {
      $group: {
        _id: { rule: '$rule', type: '$type' },
        count: { $sum: 1 },
      },
    },
  ]);

  for (const row of rows) {
    const ruleKey = String(row._id.rule);
    const current = countsMap.get(ruleKey) ?? {
      confirmations: 0,
      disputes: 0,
    };

    if (row._id.type === 'confirm') {
      current.confirmations = row.count;
    } else if (row._id.type === 'dispute') {
      current.disputes = row.count;
    }

    countsMap.set(ruleKey, current);
  }

  return countsMap;
}

export async function getGroundBoundaries(groundId, limit = BOUNDARIES_LIMIT) {
  const rawBoundaries = await BoundaryPreset.find({ ground: groundId })
    .sort({ lastUsedAt: -1, createdAt: -1 })
    .limit(limit)
    .populate('createdBy', 'name')
    .populate('lastUsedBy', 'name')
    .lean();

  const sorted = sortBoundariesByLastUsed(rawBoundaries).map(serializeBoundary);
  return {
    boundaries: sorted,
    lastUsedBoundary: pickLastUsedBoundary(sorted),
  };
}

export async function getGroundRules(groundId, limit = RULES_LIMIT) {
  const rawRules = await GroundRule.find({ ground: groundId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate('createdBy', 'name')
    .lean();

  const countsMap = await getRuleVoteCountsByRuleIds(
    rawRules.map((rule) => rule._id)
  );

  return rawRules.map((rule) =>
    serializeRule(rule, countsMap.get(String(rule._id)))
  );
}
