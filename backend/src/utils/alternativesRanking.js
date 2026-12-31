export const BASE_SCORE = 50;
export const DEFAULT_RADIUS_KM = 10;
export const MAX_RADIUS_KM = 25;
export const DEFAULT_LIMIT = 5;
export const MAX_LIMIT = 10;
export const EARTH_RADIUS_KM = 6371;

export const CONDITION_SCORES = {
  playable: 25,
  wet: -10,
  waterlogged: -35,
  'lights-off': -20,
  unsafe: -45,
};

const CONDITION_LABELS = {
  playable: 'Playable',
  wet: 'Wet',
  waterlogged: 'Waterlogged',
  'lights-off': 'Lights off',
  unsafe: 'Unsafe',
};

export const CROWD_SCORES = {
  empty: 20,
  few: 12,
  busy: -12,
  full: -30,
};

const CROWD_LABELS = {
  empty: 'Crowd: Empty',
  few: 'Crowd: Few',
  busy: 'Crowd: Busy',
  full: 'Crowd: Full',
};

export const ACCESS_SCORES = {
  public: 5,
  college: 0,
  'permission-needed': -10,
};

export const CONFIDENCE_SCORES = {
  high: 5,
  medium: 0,
  low: -5,
};

export const HEADING_PENALTY_PER_PLAYER = 3;
export const HEADING_PENALTY_CAP = 15;
export const DISTANCE_FREE_KM = 1;
export const DISTANCE_PENALTY_PER_KM = 2;
export const DISTANCE_PENALTY_CAP = 20;

export function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function roundDistanceKm(km) {
  return Math.round(km * 10) / 10;
}

function getEffectiveConfidence(liveSummary) {
  const levels = [];
  if (liveSummary?.condition?.confidence) {
    levels.push(liveSummary.condition.confidence);
  }
  if (liveSummary?.crowd?.confidence) {
    levels.push(liveSummary.crowd.confidence);
  }

  if (levels.length === 0) {
    return null;
  }
  if (levels.includes('low')) {
    return 'low';
  }
  if (levels.every((level) => level === 'high')) {
    return 'high';
  }
  return 'medium';
}

export function scoreAlternativeCandidate({
  ground,
  distanceKm,
  liveSummary,
  headingSummary,
}) {
  let score = BASE_SCORE;
  const reasons = [];
  const warnings = [];

  // 1. Condition (never boost unknown)
  const conditionValue = liveSummary?.condition?.value ?? null;
  if (conditionValue && Object.hasOwn(CONDITION_SCORES, conditionValue)) {
    score += CONDITION_SCORES[conditionValue];
    const label = CONDITION_LABELS[conditionValue] ?? conditionValue;
    if (conditionValue === 'playable') {
      reasons.push(label);
    } else {
      warnings.push(label);
    }
  } else {
    warnings.push('Condition unknown');
  }

  // 2. Crowd (never boost unknown)
  const crowdValue = liveSummary?.crowd?.value ?? null;
  if (crowdValue && Object.hasOwn(CROWD_SCORES, crowdValue)) {
    score += CROWD_SCORES[crowdValue];
    const label = CROWD_LABELS[crowdValue] ?? `Crowd: ${crowdValue}`;
    if (crowdValue === 'empty' || crowdValue === 'few') {
      reasons.push(label);
    } else {
      warnings.push(label);
    }
  } else {
    warnings.push('Crowd unknown');
  }

  // 3. Heading intent penalty (-3 per player, capped at -15)
  const headingCount = headingSummary?.count ?? 0;
  if (headingCount > 0) {
    const headingPenalty = Math.min(
      HEADING_PENALTY_CAP,
      headingCount * HEADING_PENALTY_PER_PLAYER
    );
    score -= headingPenalty;
    reasons.push(`${headingCount} heading there`);
  }

  // 4. Distance penalty (-2 per km beyond 1 km, capped at -20)
  const safeDistance =
    typeof distanceKm === 'number' && Number.isFinite(distanceKm)
      ? Math.max(0, distanceKm)
      : 0;
  const extraKm = Math.max(0, safeDistance - DISTANCE_FREE_KM);
  const distancePenalty = Math.min(
    DISTANCE_PENALTY_CAP,
    extraKm * DISTANCE_PENALTY_PER_KM
  );
  score -= distancePenalty;
  reasons.push(`${safeDistance.toFixed(1)} km away`);

  // 5. Access type
  if (ground?.accessType && Object.hasOwn(ACCESS_SCORES, ground.accessType)) {
    score += ACCESS_SCORES[ground.accessType];
  }
  if (ground?.accessType === 'public') {
    reasons.push('Free public access');
  } else if (ground?.accessType === 'college') {
    reasons.push('College ground');
  } else if (ground?.accessType === 'permission-needed') {
    warnings.push('Permission needed');
  }

  // 6. Confidence adjustment from active live reports only
  const confidence = getEffectiveConfidence(liveSummary);
  if (confidence && Object.hasOwn(CONFIDENCE_SCORES, confidence)) {
    score += CONFIDENCE_SCORES[confidence];
  }

  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));

  return {
    score: clampedScore,
    reasons,
    warnings,
  };
}

export function rankAlternativeCandidates(candidates) {
  if (!Array.isArray(candidates)) {
    return [];
  }

  return candidates
    .filter((item) => item?.accessType !== 'restricted')
    .sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      if (a.distanceKm !== b.distanceKm) {
        return a.distanceKm - b.distanceKm;
      }
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
}
