import mongoose from 'mongoose';
import Confirmation from '../models/Confirmation.js';
import StatusReport, {
  CONDITION_EXPIRY_MINUTES,
  CROWD_EXPIRY_MINUTES,
} from '../models/StatusReport.js';

/**
 * Deterministic confidence formula from report age and net votes (confirmations - disputes):
 * - If netVotes < 0 (more disputes than confirmations), confidence is always "low".
 * - Freshness points based on ageMinutes / expiryWindowMinutes
 *   (condition window = 180 min, crowd window = 45 min):
 *   - ratio <= 1/3 (first third): +2
 *   - ratio <= 2/3 (middle third): +1
 *   - ratio >  2/3 (final third):  0
 * - score = freshnessPoints + netVotes
 *   - score >= 3 -> "high"
 *   - score >= 1 -> "medium"
 *   - else       -> "low"
 */
export function computeConfidence({
  ageMinutes,
  windowMinutes,
  confirmations = 0,
  disputes = 0,
}) {
  const netVotes = confirmations - disputes;
  if (netVotes < 0) {
    return 'low';
  }

  const ratio = windowMinutes > 0 ? ageMinutes / windowMinutes : 1;
  let freshnessPoints = 0;

  if (ratio <= 1 / 3) {
    freshnessPoints = 2;
  } else if (ratio <= 2 / 3) {
    freshnessPoints = 1;
  }

  const score = freshnessPoints + netVotes;
  if (score >= 3) {
    return 'high';
  }
  if (score >= 1) {
    return 'medium';
  }
  return 'low';
}

export function emptyLiveSummary() {
  return {
    condition: null,
    crowd: null,
    latestReportId: null,
    latestReportedAt: null,
  };
}

function getAgeMinutes(reportedAtMs, nowMs) {
  return Math.max(0, Math.floor((nowMs - reportedAtMs) / 60000));
}

function buildMetricEntry({
  value,
  reportedAt,
  expiresAt,
  windowMinutes,
  counts,
  nowMs,
}) {
  const reportedAtMs = new Date(reportedAt).getTime();
  const expiresAtDate = new Date(expiresAt);
  const ageMinutes = getAgeMinutes(reportedAtMs, nowMs);
  const confirmations = counts?.confirmations ?? 0;
  const disputes = counts?.disputes ?? 0;

  return {
    value,
    reportedAt: new Date(reportedAtMs).toISOString(),
    expiresAt: expiresAtDate.toISOString(),
    ageMinutes,
    confirmations,
    disputes,
    confidence: computeConfidence({
      ageMinutes,
      windowMinutes,
      confirmations,
      disputes,
    }),
  };
}

export function buildLiveSummaryFromReports(
  reports,
  countsByReportId = new Map(),
  now = new Date()
) {
  if (!Array.isArray(reports) || reports.length === 0) {
    return emptyLiveSummary();
  }

  const nowMs = new Date(now).getTime();
  const sortedReports = [...reports].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  // Strictly > nowMs so a report at or past its expiry time is never shown as live.
  const latestConditionReport = sortedReports.find(
    (report) => new Date(report.conditionExpiresAt).getTime() > nowMs
  );
  const latestCrowdReport = sortedReports.find(
    (report) => new Date(report.crowdExpiresAt).getTime() > nowMs
  );

  const condition = latestConditionReport
    ? buildMetricEntry({
        value: latestConditionReport.condition,
        reportedAt: latestConditionReport.createdAt,
        expiresAt: latestConditionReport.conditionExpiresAt,
        windowMinutes: CONDITION_EXPIRY_MINUTES,
        counts: countsByReportId.get(String(latestConditionReport._id)),
        nowMs,
      })
    : null;

  const crowd = latestCrowdReport
    ? buildMetricEntry({
        value: latestCrowdReport.crowd,
        reportedAt: latestCrowdReport.createdAt,
        expiresAt: latestCrowdReport.crowdExpiresAt,
        windowMinutes: CROWD_EXPIRY_MINUTES,
        counts: countsByReportId.get(String(latestCrowdReport._id)),
        nowMs,
      })
    : null;

  // Pick the newest active report among the condition/crowd sources.
  let latestActiveReport = null;
  if (latestConditionReport && latestCrowdReport) {
    latestActiveReport =
      new Date(latestConditionReport.createdAt).getTime() >=
      new Date(latestCrowdReport.createdAt).getTime()
        ? latestConditionReport
        : latestCrowdReport;
  } else {
    latestActiveReport = latestConditionReport || latestCrowdReport || null;
  }

  return {
    condition,
    crowd,
    latestReportId: latestActiveReport ? String(latestActiveReport._id) : null,
    latestReportedAt: latestActiveReport
      ? new Date(latestActiveReport.createdAt).toISOString()
      : null,
  };
}

export async function getVoteCountsByReportIds(reportIds) {
  const countsMap = new Map();
  if (!Array.isArray(reportIds) || reportIds.length === 0) {
    return countsMap;
  }

  const uniqueIds = [];
  const seen = new Set();
  for (const id of reportIds) {
    const key = String(id);
    if (!seen.has(key) && mongoose.isValidObjectId(key)) {
      seen.add(key);
      uniqueIds.push(new mongoose.Types.ObjectId(key));
    }
  }

  if (uniqueIds.length === 0) {
    return countsMap;
  }

  const rows = await Confirmation.aggregate([
    { $match: { report: { $in: uniqueIds } } },
    {
      $group: {
        _id: { report: '$report', type: '$type' },
        count: { $sum: 1 },
      },
    },
  ]);

  for (const row of rows) {
    const reportKey = String(row._id.report);
    const current = countsMap.get(reportKey) ?? {
      confirmations: 0,
      disputes: 0,
    };

    if (row._id.type === 'confirm') {
      current.confirmations = row.count;
    } else if (row._id.type === 'dispute') {
      current.disputes = row.count;
    }

    countsMap.set(reportKey, current);
  }

  return countsMap;
}

export async function getLiveSummariesForGrounds(groundIds, now = new Date()) {
  const summaryMap = new Map();
  if (!Array.isArray(groundIds) || groundIds.length === 0) {
    return summaryMap;
  }

  const uniqueGroundObjectIds = [];
  for (const id of groundIds) {
    const key = String(id);
    if (!summaryMap.has(key) && mongoose.isValidObjectId(key)) {
      summaryMap.set(key, emptyLiveSummary());
      uniqueGroundObjectIds.push(new mongoose.Types.ObjectId(key));
    }
  }

  if (uniqueGroundObjectIds.length === 0) {
    return summaryMap;
  }

  const activeReports = await StatusReport.find({
    ground: { $in: uniqueGroundObjectIds },
    $or: [
      { conditionExpiresAt: { $gt: now } },
      { crowdExpiresAt: { $gt: now } },
    ],
  })
    .sort({ createdAt: -1 })
    .select('_id ground condition crowd createdAt conditionExpiresAt crowdExpiresAt')
    .lean();

  // Keep only the newest active condition report and newest active crowd report per ground.
  const selectedByGround = new Map();
  const reportIdsForCounts = [];
  const seenReportIds = new Set();
  const nowMs = now.getTime();

  for (const report of activeReports) {
    const groundKey = String(report.ground);
    const entry = selectedByGround.get(groundKey) ?? {
      conditionReport: null,
      crowdReport: null,
    };

    const conditionActive = new Date(report.conditionExpiresAt).getTime() > nowMs;
    const crowdActive = new Date(report.crowdExpiresAt).getTime() > nowMs;

    let selected = false;
    if (conditionActive && !entry.conditionReport) {
      entry.conditionReport = report;
      selected = true;
    }
    if (crowdActive && !entry.crowdReport) {
      entry.crowdReport = report;
      selected = true;
    }

    if (selected) {
      selectedByGround.set(groundKey, entry);
      const reportKey = String(report._id);
      if (!seenReportIds.has(reportKey)) {
        seenReportIds.add(reportKey);
        reportIdsForCounts.push(report._id);
      }
    }
  }

  const countsByReportId = await getVoteCountsByReportIds(reportIdsForCounts);

  for (const [groundKey, entry] of selectedByGround.entries()) {
    const reportsForSummary = [];
    if (entry.conditionReport) {
      reportsForSummary.push(entry.conditionReport);
    }
    if (
      entry.crowdReport &&
      String(entry.crowdReport._id) !== String(entry.conditionReport?._id)
    ) {
      reportsForSummary.push(entry.crowdReport);
    }

    summaryMap.set(
      groundKey,
      buildLiveSummaryFromReports(reportsForSummary, countsByReportId, now)
    );
  }

  return summaryMap;
}

export async function getGroundLiveSummary(groundId, now = new Date()) {
  const summaries = await getLiveSummariesForGrounds([groundId], now);
  return summaries.get(String(groundId)) ?? emptyLiveSummary();
}

export function serializeReport(report, counts, now = new Date()) {
  const nowMs = new Date(now).getTime();
  const isConditionExpired =
    new Date(report.conditionExpiresAt).getTime() <= nowMs;
  const isCrowdExpired = new Date(report.crowdExpiresAt).getTime() <= nowMs;

  // Expose display name only; never expose reporter email, passwordHash, or token.
  const reporterName =
    typeof report.reportedBy === 'object' && report.reportedBy?.name
      ? report.reportedBy.name
      : 'Local player';

  return {
    _id: String(report._id),
    ground: String(report.ground),
    reportedBy: {
      name: reporterName,
    },
    condition: report.condition,
    crowd: report.crowd,
    note: report.note || '',
    createdAt: new Date(report.createdAt).toISOString(),
    conditionExpiresAt: new Date(report.conditionExpiresAt).toISOString(),
    crowdExpiresAt: new Date(report.crowdExpiresAt).toISOString(),
    confirmations: counts?.confirmations ?? 0,
    disputes: counts?.disputes ?? 0,
    isConditionExpired,
    isCrowdExpired,
    isExpired: isConditionExpired && isCrowdExpired,
  };
}
