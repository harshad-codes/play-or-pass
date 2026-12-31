import { ACCESS_TYPES } from '../models/Ground.js';
import { haversineKm } from './alternativesRanking.js';

export const DUPLICATE_RADIUS_KM = 0.5;
export const MAX_REJECTION_REASON_LENGTH = 200;
export const DEFAULT_HIDE_REASON = 'Hidden by admin';
export const ADMIN_GROUND_STATUS_FILTERS = [
  'pending',
  'approved',
  'rejected',
  'all',
];
export const REVIEW_ACTIONS = ['approve', 'reject'];

export function checkHideEligibility(ground) {
  if (ground?.isDemo) {
    return {
      ok: false,
      status: 400,
      error: 'Demo grounds cannot be hidden.',
    };
  }
  if (ground?.status !== 'approved') {
    return {
      ok: false,
      status: 409,
      error: `Only approved grounds can be hidden. This ground is currently ${ground?.status}.`,
    };
  }
  return { ok: true };
}

export function validateHidePayload(body) {
  const { rejectionReason } = body ?? {};
  const errors = [];
  let trimmedReason = DEFAULT_HIDE_REASON;

  if (rejectionReason !== undefined && rejectionReason !== null) {
    if (typeof rejectionReason !== 'string') {
      errors.push('rejectionReason must be a string if provided.');
    } else {
      const candidate = rejectionReason.trim();
      if (candidate.length > MAX_REJECTION_REASON_LENGTH) {
        errors.push(
          `rejectionReason must be at most ${MAX_REJECTION_REASON_LENGTH} characters.`
        );
      } else if (candidate) {
        trimmedReason = candidate;
      }
    }
  }

  return {
    errors,
    sanitized: {
      rejectionReason: trimmedReason,
    },
  };
}

export function normalizeGroundName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function roundTwoDecimals(value) {
  return Math.round(value * 100) / 100;
}

export function findDuplicateWarning(targetGround, poolGrounds) {
  if (!targetGround || !Array.isArray(poolGrounds)) {
    return { possibleDuplicate: false, nearby: [] };
  }

  const targetId = String(targetGround._id);
  const targetName = normalizeGroundName(targetGround.name);
  const targetCoords = targetGround.location?.coordinates;
  const hasTargetCoords =
    Array.isArray(targetCoords) &&
    targetCoords.length === 2 &&
    Number.isFinite(targetCoords[0]) &&
    Number.isFinite(targetCoords[1]);

  const nearby = [];

  for (const other of poolGrounds) {
    if (!other || String(other._id) === targetId) {
      continue;
    }
    if (other.status !== 'approved' && other.status !== 'pending') {
      continue;
    }

    const sameName =
      Boolean(targetName) && normalizeGroundName(other.name) === targetName;

    let distanceKm = null;
    const otherCoords = other.location?.coordinates;
    if (
      hasTargetCoords &&
      Array.isArray(otherCoords) &&
      otherCoords.length === 2 &&
      Number.isFinite(otherCoords[0]) &&
      Number.isFinite(otherCoords[1])
    ) {
      distanceKm = roundTwoDecimals(
        haversineKm(
          targetCoords[1],
          targetCoords[0],
          otherCoords[1],
          otherCoords[0]
        )
      );
    }

    const isClose =
      distanceKm !== null && distanceKm <= DUPLICATE_RADIUS_KM;

    if (sameName || isClose) {
      nearby.push({
        id: String(other._id),
        name: other.name,
        distanceKm,
        status: other.status,
      });
    }
  }

  nearby.sort((a, b) => {
    const aDist = a.distanceKm === null ? Infinity : a.distanceKm;
    const bDist = b.distanceKm === null ? Infinity : b.distanceKm;
    return aDist - bDist;
  });

  return {
    possibleDuplicate: nearby.length > 0,
    nearby: nearby.slice(0, 5),
  };
}

export function validateReviewPayload(body) {
  const { action, rejectionReason, accessType } = body ?? {};
  const errors = [];

  if (typeof action !== 'string' || !REVIEW_ACTIONS.includes(action)) {
    errors.push(
      `action is required and must be one of: ${REVIEW_ACTIONS.join(', ')}.`
    );
  }

  let trimmedReason = '';
  if (rejectionReason !== undefined && rejectionReason !== null) {
    if (typeof rejectionReason !== 'string') {
      errors.push('rejectionReason must be a string if provided.');
    } else {
      trimmedReason = rejectionReason.trim();
      if (trimmedReason.length > MAX_REJECTION_REASON_LENGTH) {
        errors.push(
          `rejectionReason must be at most ${MAX_REJECTION_REASON_LENGTH} characters.`
        );
      }
    }
  }

  let normalizedAccessType;
  if (accessType !== undefined && accessType !== null && accessType !== '') {
    if (typeof accessType !== 'string' || !ACCESS_TYPES.includes(accessType)) {
      errors.push(
        `accessType must be one of: ${ACCESS_TYPES.join(', ')}.`
      );
    } else {
      normalizedAccessType = accessType;
    }
  }

  return {
    errors,
    sanitized: {
      action,
      rejectionReason: trimmedReason,
      accessType: normalizedAccessType,
    },
  };
}

export function serializeAdminGround(ground, duplicateWarning) {
  const submitterName =
    typeof ground.submittedBy === 'object' && ground.submittedBy?.name
      ? ground.submittedBy.name
      : null;
  const reviewerName =
    typeof ground.reviewedBy === 'object' && ground.reviewedBy?.name
      ? ground.reviewedBy.name
      : null;

  return {
    _id: String(ground._id),
    name: ground.name,
    area: ground.area,
    city: ground.city,
    location: ground.location,
    accessType: ground.accessType,
    surfaceType: ground.surfaceType,
    pitchType: ground.pitchType,
    description: ground.description || '',
    photos: Array.isArray(ground.photos) ? ground.photos : [],
    status: ground.status,
    isDemo: Boolean(ground.isDemo),
    submittedBy: submitterName ? { name: submitterName } : null,
    reviewedBy: reviewerName ? { name: reviewerName } : null,
    reviewedAt: ground.reviewedAt
      ? new Date(ground.reviewedAt).toISOString()
      : null,
    rejectionReason: ground.rejectionReason || '',
    createdAt: ground.createdAt
      ? new Date(ground.createdAt).toISOString()
      : null,
    updatedAt: ground.updatedAt
      ? new Date(ground.updatedAt).toISOString()
      : null,
    duplicateWarning: duplicateWarning ?? {
      possibleDuplicate: false,
      nearby: [],
    },
  };
}
