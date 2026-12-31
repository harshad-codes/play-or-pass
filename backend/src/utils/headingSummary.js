import mongoose from 'mongoose';
import HeadingIntent, {
  ALLOWED_ARRIVAL_MINUTES,
  HEADING_GRACE_MS,
} from '../models/HeadingIntent.js';

export function emptyHeadingSummary() {
  return {
    count: 0,
    nextArrivalAt: null,
    latestExpiresAt: null,
  };
}

export function isValidArrivalMinutes(value) {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    ALLOWED_ARRIVAL_MINUTES.includes(value)
  );
}

export function computeHeadingDates(arrivalInMinutes, now = new Date()) {
  if (!isValidArrivalMinutes(arrivalInMinutes)) {
    throw new Error(
      `arrivalInMinutes must be one of: ${ALLOWED_ARRIVAL_MINUTES.join(', ')}`
    );
  }

  const nowMs = new Date(now).getTime();
  const expectedArrivalAt = new Date(nowMs + arrivalInMinutes * 60 * 1000);
  const expiresAt = new Date(expectedArrivalAt.getTime() + HEADING_GRACE_MS);

  return { expectedArrivalAt, expiresAt };
}

export function isHeadingIntentActive(intent, now = new Date()) {
  if (!intent || intent.cancelledAt) {
    return false;
  }
  return new Date(intent.expiresAt).getTime() > new Date(now).getTime();
}

export function buildHeadingSummaryFromIntents(intents, now = new Date()) {
  if (!Array.isArray(intents) || intents.length === 0) {
    return emptyHeadingSummary();
  }

  const active = intents.filter((intent) => isHeadingIntentActive(intent, now));
  if (active.length === 0) {
    return emptyHeadingSummary();
  }

  let earliestArrivalMs = Infinity;
  let latestExpiresMs = -Infinity;

  for (const intent of active) {
    const arrivalMs = new Date(intent.expectedArrivalAt).getTime();
    const expiresMs = new Date(intent.expiresAt).getTime();
    if (arrivalMs < earliestArrivalMs) {
      earliestArrivalMs = arrivalMs;
    }
    if (expiresMs > latestExpiresMs) {
      latestExpiresMs = expiresMs;
    }
  }

  return {
    count: active.length,
    nextArrivalAt: new Date(earliestArrivalMs).toISOString(),
    latestExpiresAt: new Date(latestExpiresMs).toISOString(),
  };
}

export function serializeHeadingIntent(intent, now = new Date()) {
  return {
    id: String(intent._id),
    ground: String(intent.ground),
    expectedArrivalAt: new Date(intent.expectedArrivalAt).toISOString(),
    expiresAt: new Date(intent.expiresAt).toISOString(),
    cancelledAt: intent.cancelledAt
      ? new Date(intent.cancelledAt).toISOString()
      : null,
    isActive: isHeadingIntentActive(intent, now),
  };
}

export async function getHeadingSummariesForGrounds(
  groundIds,
  now = new Date()
) {
  const summaryMap = new Map();
  if (!Array.isArray(groundIds) || groundIds.length === 0) {
    return summaryMap;
  }

  const uniqueGroundObjectIds = [];
  for (const id of groundIds) {
    const key = String(id);
    if (!summaryMap.has(key) && mongoose.isValidObjectId(key)) {
      summaryMap.set(key, emptyHeadingSummary());
      uniqueGroundObjectIds.push(new mongoose.Types.ObjectId(key));
    }
  }

  if (uniqueGroundObjectIds.length === 0) {
    return summaryMap;
  }

  const activeIntents = await HeadingIntent.find({
    ground: { $in: uniqueGroundObjectIds },
    cancelledAt: null,
    expiresAt: { $gt: now },
  })
    .select('ground expectedArrivalAt expiresAt cancelledAt')
    .lean();

  const grouped = new Map();
  for (const intent of activeIntents) {
    const key = String(intent.ground);
    const list = grouped.get(key) ?? [];
    list.push(intent);
    grouped.set(key, list);
  }

  for (const [groundKey, intents] of grouped.entries()) {
    summaryMap.set(groundKey, buildHeadingSummaryFromIntents(intents, now));
  }

  return summaryMap;
}

export async function getGroundHeadingSummary(groundId, now = new Date()) {
  const map = await getHeadingSummariesForGrounds([groundId], now);
  return map.get(String(groundId)) ?? emptyHeadingSummary();
}
