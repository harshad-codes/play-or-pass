import { IST_OFFSET_MS } from './weatherClient.js';

export const BUSY_PATTERN_DAYS = 28;
export const BUSY_PATTERN_MIN_REPORTS = 5;

export const CROWD_SCORES = {
  empty: 0,
  few: 1,
  busy: 2,
  full: 3,
};

/**
 * Surface drying parameters (estimate only — not a guarantee):
 * - hoursPerMm: extra drying hours estimated per mm of rain in last 24h
 * - wetHours: baseline recovery hours after a "wet" report
 * - waterloggedHours: baseline recovery hours after a "waterlogged" report
 */
const SURFACE_DRYING_PROFILES = {
  concrete: { label: 'Concrete', hoursPerMm: 0.3, wetHours: 2, waterloggedHours: 6 },
  turf: { label: 'Turf', hoursPerMm: 0.4, wetHours: 3, waterloggedHours: 8 },
  grass: { label: 'Grass', hoursPerMm: 0.8, wetHours: 5, waterloggedHours: 14 },
  mixed: { label: 'Mixed', hoursPerMm: 0.8, wetHours: 5, waterloggedHours: 14 },
  unknown: { label: 'Unknown', hoursPerMm: 0.9, wetHours: 6, waterloggedHours: 16 },
  mud: { label: 'Mud', hoursPerMm: 1.2, wetHours: 8, waterloggedHours: 24 },
};

const LEVEL_SEVERITY = {
  unknown: -1,
  'likely-dry': 0,
  'may-be-wet': 1,
  'likely-wet': 2,
  'waterlogged-risk': 3,
};

function elevateLevel(current, candidate) {
  return (LEVEL_SEVERITY[candidate] ?? -1) > (LEVEL_SEVERITY[current] ?? -1)
    ? candidate
    : current;
}

/**
 * Explainable drying estimate combining Open-Meteo rainfall, ground surfaceType,
 * and the latest active condition report. Always labelled as an estimate only.
 */
export function estimateDrying({
  weather = null,
  surfaceType = 'unknown',
  latestCondition = null,
  now = new Date(),
}) {
  const nowMs = new Date(now).getTime();
  const profile =
    SURFACE_DRYING_PROFILES[surfaceType] ?? SURFACE_DRYING_PROFILES.unknown;
  const reasons = [];

  if (!weather && !latestCondition) {
    return {
      dryingLevel: 'unknown',
      estimatedDryBy: null,
      reasons: ['No recent weather data or active condition report available.'],
    };
  }

  let level = 'likely-dry';
  let estimatedDryMs = null;

  const rain24 = weather?.rainLast24hMm ?? 0;
  const rainNext6 = weather?.rainNext6hMm ?? 0;
  const probNext6 = weather?.maxRainProbabilityNext6h ?? 0;

  // 1. Weather-based signals
  if (weather) {
    if (weather.rainingNow) {
      level = elevateLevel(level, 'likely-wet');
      reasons.push('It is currently raining.');
      estimatedDryMs = Math.max(
        estimatedDryMs ?? 0,
        nowMs + Math.max(2, profile.wetHours) * 3600000
      );
    }

    if (rain24 >= 25 || (surfaceType === 'mud' && rain24 >= 15)) {
      const target =
        surfaceType === 'concrete' || surfaceType === 'turf'
          ? 'likely-wet'
          : 'waterlogged-risk';
      level = elevateLevel(level, target);
      reasons.push(
        `Heavy rain in last 24h (${rain24.toFixed(1)} mm) on ${profile.label.toLowerCase()} surface.`
      );
      const dryHours = Math.min(48, Math.max(3, Math.ceil(rain24 * profile.hoursPerMm)));
      estimatedDryMs = Math.max(estimatedDryMs ?? 0, nowMs + dryHours * 3600000);
    } else if (rain24 >= 5 || (surfaceType === 'mud' && rain24 >= 2)) {
      const target = surfaceType === 'mud' ? 'likely-wet' : 'may-be-wet';
      level = elevateLevel(level, target);
      reasons.push(`Moderate rain in last 24h (${rain24.toFixed(1)} mm).`);
      const dryHours = Math.min(36, Math.max(1, Math.ceil(rain24 * profile.hoursPerMm)));
      estimatedDryMs = Math.max(estimatedDryMs ?? 0, nowMs + dryHours * 3600000);
    } else if (rain24 >= 1) {
      level = elevateLevel(level, 'may-be-wet');
      reasons.push(`Light rain in last 24h (${rain24.toFixed(1)} mm).`);
      const dryHours = Math.max(1, Math.ceil(rain24 * profile.hoursPerMm));
      estimatedDryMs = Math.max(estimatedDryMs ?? 0, nowMs + dryHours * 3600000);
    } else if (!weather.rainingNow) {
      reasons.push(`Little or no rain in last 24h (${rain24.toFixed(1)} mm).`);
    }

    if (rainNext6 >= 2 || probNext6 >= 60) {
      level = elevateLevel(level, 'may-be-wet');
      reasons.push(
        `Upcoming rain risk (${rainNext6.toFixed(1)} mm, ${probNext6}% chance in next 6h).`
      );
      estimatedDryMs = Math.max(estimatedDryMs ?? 0, nowMs + 6 * 3600000);
    }
  } else {
    reasons.push('Weather data unavailable; using recent player report only.');
  }

  // 2. Active player condition report overrides
  if (latestCondition?.value) {
    const reportedMs = latestCondition.reportedAt
      ? new Date(latestCondition.reportedAt).getTime()
      : nowMs;
    const ageText =
      typeof latestCondition.ageMinutes === 'number'
        ? `${latestCondition.ageMinutes} min ago`
        : 'recently';

    if (latestCondition.value === 'waterlogged') {
      level = 'waterlogged-risk';
      reasons.unshift(`Recent report (${ageText}) flagged ground as waterlogged.`);
      estimatedDryMs = Math.max(
        nowMs + 2 * 3600000,
        reportedMs + profile.waterloggedHours * 3600000
      );
    } else if (latestCondition.value === 'wet') {
      const target = rain24 >= 20 ? 'waterlogged-risk' : 'likely-wet';
      level = elevateLevel(level, target);
      reasons.unshift(`Recent report (${ageText}) flagged ground as wet.`);
      estimatedDryMs = Math.max(
        nowMs + 1 * 3600000,
        reportedMs + profile.wetHours * 3600000
      );
    } else if (latestCondition.value === 'playable') {
      reasons.unshift(`Recent report (${ageText}) says ground is playable.`);
      // Keep playable report respected unless it is actively raining or heavy rain forecast.
      if (
        weather &&
        !weather.rainingNow &&
        rain24 < 5 &&
        rainNext6 < 2 &&
        probNext6 < 60
      ) {
        level = 'likely-dry';
        estimatedDryMs = null;
      }
    }
  }

  // 3. Surface note when drying risk exists
  if (level !== 'likely-dry') {
    if (surfaceType === 'mud') {
      reasons.push('Mud surface holds water and dries slower.');
    } else if (surfaceType === 'concrete' || surfaceType === 'turf') {
      reasons.push(`${profile.label} surface typically drains faster.`);
    }
  }

  return {
    dryingLevel: level,
    estimatedDryBy:
      level === 'likely-dry' || estimatedDryMs === null
        ? null
        : new Date(estimatedDryMs).toISOString(),
    reasons,
  };
}

export function getIstHour(dateInput) {
  const ms = new Date(dateInput).getTime();
  return new Date(ms + IST_OFFSET_MS).getUTCHours();
}

export function formatIstHourLabel(hour) {
  const normalized = ((hour % 24) + 24) % 24;
  if (normalized === 0) return '12 AM';
  if (normalized === 12) return '12 PM';
  if (normalized < 12) return `${normalized} AM`;
  return `${normalized - 12} PM`;
}

export function labelForCrowdScore(avgScore) {
  if (avgScore < 0.5) return 'Empty';
  if (avgScore < 1.5) return 'Few';
  if (avgScore < 2.5) return 'Busy';
  return 'Full';
}

export function buildBusyPattern(reports, now = new Date()) {
  const nowMs = new Date(now).getTime();
  const cutoffMs = nowMs - BUSY_PATTERN_DAYS * 24 * 60 * 60 * 1000;

  const buckets = new Map();
  let totalReports = 0;

  if (Array.isArray(reports)) {
    for (const report of reports) {
      const createdMs = new Date(report?.createdAt).getTime();
      if (!Number.isFinite(createdMs) || createdMs < cutoffMs || createdMs > nowMs) {
        continue;
      }
      if (!Object.hasOwn(CROWD_SCORES, report?.crowd)) {
        continue;
      }

      const hour = getIstHour(createdMs);
      const entry = buckets.get(hour) ?? { sum: 0, count: 0 };
      entry.sum += CROWD_SCORES[report.crowd];
      entry.count += 1;
      buckets.set(hour, entry);
      totalReports += 1;
    }
  }

  let patternConfidence = 'low';
  if (totalReports >= 15) {
    patternConfidence = 'high';
  } else if (totalReports >= BUSY_PATTERN_MIN_REPORTS) {
    patternConfidence = 'medium';
  }

  const hourly = Array.from(buckets.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([hour, { sum, count }]) => {
      const avgCrowdScore = Math.round((sum / count) * 100) / 100;
      return {
        hour,
        label: formatIstHourLabel(hour),
        sampleCount: count,
        avgCrowdScore,
        crowdLabel: labelForCrowdScore(avgCrowdScore),
      };
    });

  const insufficient = totalReports < BUSY_PATTERN_MIN_REPORTS;
  const eligibleHours = insufficient
    ? []
    : hourly.filter((item) => item.sampleCount >= 2);

  const busiestHours = [...eligibleHours]
    .sort((a, b) => {
      if (b.avgCrowdScore !== a.avgCrowdScore) {
        return b.avgCrowdScore - a.avgCrowdScore;
      }
      if (b.sampleCount !== a.sampleCount) {
        return b.sampleCount - a.sampleCount;
      }
      return a.hour - b.hour;
    })
    .slice(0, 3);

  const quietestHours = [...eligibleHours]
    .sort((a, b) => {
      if (a.avgCrowdScore !== b.avgCrowdScore) {
        return a.avgCrowdScore - b.avgCrowdScore;
      }
      if (b.sampleCount !== a.sampleCount) {
        return b.sampleCount - a.sampleCount;
      }
      return a.hour - b.hour;
    })
    .slice(0, 3);

  return {
    windowDays: BUSY_PATTERN_DAYS,
    timezone: 'Asia/Kolkata',
    totalReports,
    patternConfidence,
    message: insufficient
      ? 'Not enough reports yet to show a usual pattern.'
      : null,
    busiestHours,
    quietestHours,
    hourly,
  };
}
