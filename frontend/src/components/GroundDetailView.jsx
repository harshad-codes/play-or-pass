import { useCallback, useEffect, useRef, useState } from 'react';
import { apiUrl } from '../utils/api.js';
import {
  ACCESS_BADGE_STYLES,
  CONDITION_STYLES,
  CONFIDENCE_STYLES,
  CROWD_STYLES,
  formatAgeMinutes,
  formatConditionLabel,
  formatCrowdLabel,
  formatExpiresIn,
  formatLabel,
  formatRelativeAgeFromIso,
  formatTimestamp,
} from '../utils/statusFormat.js';
import BoundarySection from './BoundarySection.jsx';
import GroundInsightsSection from './GroundInsightsSection.jsx';
import GullyRulesSection from './GullyRulesSection.jsx';
import HeadingThereSection from './HeadingThereSection.jsx';
import NearbyAlternativesSection from './NearbyAlternativesSection.jsx';
import StatusReportForm from './StatusReportForm.jsx';

export default function GroundDetailView({
  groundId,
  token,
  isLoggedIn,
  onBack,
  onSelectGround,
  onRequireLogin,
  onUnauthorized,
  onGroundSummaryUpdated,
}) {
  const [ground, setGround] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshWarning, setRefreshWarning] = useState('');
  const [votingReportId, setVotingReportId] = useState(null);
  const [voteErrors, setVoteErrors] = useState({});
  const [voteFeedback, setVoteFeedback] = useState('');
  const [insightsRefreshKey, setInsightsRefreshKey] = useState(0);
  const latestRequestIdRef = useRef(0);

  const fetchGroundDetail = useCallback(
    async (signal, { silent = false } = {}) => {
      const requestId = ++latestRequestIdRef.current;

      if (!silent) {
        setLoading(true);
        setError('');
      }
      setRefreshWarning('');

      try {
        const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
        const response = await fetch(apiUrl(`/grounds/${groundId}`), {
          cache: 'no-store',
          headers,
          signal,
        });

        let data = null;
        try {
          data = await response.json();
        } catch {
          data = null;
        }

        if (signal?.aborted || requestId !== latestRequestIdRef.current) {
          return;
        }

        if (!response.ok) {
          throw new Error(
            data?.error ||
              `Could not load ground details (status ${response.status}).`
          );
        }

        setGround(data);
        setError('');
        setRefreshWarning('');
        onGroundSummaryUpdated?.(groundId, {
          ...(data?.liveSummary ? { liveSummary: data.liveSummary } : {}),
          ...(data?.headingSummary
            ? { headingSummary: data.headingSummary }
            : {}),
        });
      } catch (err) {
        if (err.name === 'AbortError' || requestId !== latestRequestIdRef.current) {
          return;
        }
        if (silent) {
          setRefreshWarning(
            'Could not refresh latest server state. Showing most recent update.'
          );
        } else {
          setGround(null);
          setError(err.message || 'Unable to reach the server.');
        }
      } finally {
        if (
          !signal?.aborted &&
          requestId === latestRequestIdRef.current &&
          !silent
        ) {
          setLoading(false);
        }
      }
    },
    [groundId, token, onGroundSummaryUpdated]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchGroundDetail(controller.signal);
    return () => controller.abort();
  }, [fetchGroundDetail]);

  async function handleReportSubmitted(payload) {
    // Discard any older in-flight GET so it cannot overwrite the new report.
    latestRequestIdRef.current += 1;

    setGround((prev) => {
      if (!prev) {
        return prev;
      }

      const nextRecentReports = payload?.report
        ? [
            payload.report,
            ...(Array.isArray(prev.recentReports)
              ? prev.recentReports.filter(
                  (report) => report._id !== payload.report._id
                )
              : []),
          ].slice(0, 10)
        : prev.recentReports;

      return {
        ...prev,
        liveSummary: payload?.liveSummary ?? prev.liveSummary,
        recentReports: nextRecentReports,
      };
    });

    if (payload?.liveSummary) {
      onGroundSummaryUpdated?.(groundId, { liveSummary: payload.liveSummary });
    }
    setVoteFeedback('');
    setVoteErrors({});
    setInsightsRefreshKey((key) => key + 1);
    await fetchGroundDetail(undefined, { silent: true });
  }

  async function handleHeadingUpdated(
    nextHeadingSummary,
    nextMyIntent,
    { refetch = false } = {}
  ) {
    latestRequestIdRef.current += 1;

    setGround((prev) => {
      if (!prev) {
        return prev;
      }
      return {
        ...prev,
        headingSummary: nextHeadingSummary ?? prev.headingSummary,
        myHeadingIntent: nextMyIntent,
      };
    });

    if (nextHeadingSummary) {
      onGroundSummaryUpdated?.(groundId, { headingSummary: nextHeadingSummary });
    }

    if (refetch) {
      await fetchGroundDetail(undefined, { silent: true });
    }
  }

  function sortBoundariesClient(list) {
    return [...list].sort((a, b) => {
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

  function handleBoundaryCreated(newBoundary) {
    if (!newBoundary) {
      return;
    }
    latestRequestIdRef.current += 1;
    setGround((prev) => {
      if (!prev) {
        return prev;
      }
      const existing = Array.isArray(prev.boundaries) ? prev.boundaries : [];
      const nextBoundaries = sortBoundariesClient([
        newBoundary,
        ...existing.filter((item) => item._id !== newBoundary._id),
      ]).slice(0, 10);
      const nextLastUsed = nextBoundaries[0]?.lastUsedAt
        ? nextBoundaries[0]
        : null;
      return {
        ...prev,
        boundaries: nextBoundaries,
        lastUsedBoundary: nextLastUsed,
      };
    });
  }

  function handleBoundaryMarkedUsed(updatedBoundary) {
    if (!updatedBoundary) {
      return;
    }
    latestRequestIdRef.current += 1;
    setGround((prev) => {
      if (!prev) {
        return prev;
      }
      const existing = Array.isArray(prev.boundaries) ? prev.boundaries : [];
      const nextBoundaries = sortBoundariesClient([
        updatedBoundary,
        ...existing.filter((item) => item._id !== updatedBoundary._id),
      ]).slice(0, 10);
      return {
        ...prev,
        boundaries: nextBoundaries,
        lastUsedBoundary: updatedBoundary,
      };
    });
  }

  function handleRuleCreated(newRule) {
    if (!newRule) {
      return;
    }
    latestRequestIdRef.current += 1;
    setGround((prev) => {
      if (!prev) {
        return prev;
      }
      const existing = Array.isArray(prev.rules) ? prev.rules : [];
      const nextRules = [
        newRule,
        ...existing.filter((item) => item._id !== newRule._id),
      ].slice(0, 20);
      return {
        ...prev,
        rules: nextRules,
      };
    });
  }

  function handleRuleUpdated(updatedRule) {
    if (!updatedRule) {
      return;
    }
    latestRequestIdRef.current += 1;
    setGround((prev) => {
      if (!prev) {
        return prev;
      }
      const existing = Array.isArray(prev.rules) ? prev.rules : [];
      return {
        ...prev,
        rules: existing.map((item) =>
          item._id === updatedRule._id ? updatedRule : item
        ),
      };
    });
  }

  async function handleVote(reportId, type) {
    if (!reportId) {
      return;
    }

    if (!isLoggedIn || !token) {
      onRequireLogin(
        'Login or register is required to confirm or dispute a status report.'
      );
      return;
    }

    setVotingReportId(reportId);
    setVoteFeedback('');
    setVoteErrors((prev) => {
      const next = { ...prev };
      delete next[reportId];
      return next;
    });

    try {
      const response = await fetch(apiUrl(`/reports/${reportId}/confirmations`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ type }),
      });

      if (response.status === 401) {
        onUnauthorized(
          'Your session expired. Please log in again to confirm or dispute reports.'
        );
        return;
      }

      let data = null;
      try {
        data = await response.json();
      } catch {
        data = null;
      }

      if (!response.ok) {
        setVoteErrors((prev) => ({
          ...prev,
          [reportId]:
            data?.error || `Could not save your vote (status ${response.status}).`,
        }));
        return;
      }

      // Discard any older in-flight GET and apply updated counts + confidence immediately.
      latestRequestIdRef.current += 1;
      setGround((prev) => {
        if (!prev) {
          return prev;
        }

        const nextRecentReports = Array.isArray(prev.recentReports)
          ? prev.recentReports.map((report) =>
              report._id === reportId
                ? {
                    ...report,
                    confirmations:
                      typeof data?.confirmations === 'number'
                        ? data.confirmations
                        : report.confirmations,
                    disputes:
                      typeof data?.disputes === 'number'
                        ? data.disputes
                        : report.disputes,
                  }
                : report
            )
          : prev.recentReports;

        return {
          ...prev,
          liveSummary: data?.liveSummary ?? prev.liveSummary,
          recentReports: nextRecentReports,
        };
      });

      if (data?.liveSummary) {
        onGroundSummaryUpdated?.(groundId, { liveSummary: data.liveSummary });
      }

      setVoteFeedback(
        type === 'confirm' ? 'Report confirmed.' : 'Report disputed.'
      );
      await fetchGroundDetail(undefined, { silent: true });
    } catch {
      setVoteErrors((prev) => ({
        ...prev,
        [reportId]:
          'Unable to reach the server. Please check that the backend is running and reachable.',
      }));
    } finally {
      setVotingReportId(null);
    }
  }

  const backButton = (
    <button
      type="button"
      onClick={onBack}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4"
        aria-hidden="true"
      >
        <path d="M19 12H5" />
        <path d="m12 19-7-7 7-7" />
      </svg>
      Back to grounds
    </button>
  );

  if (loading) {
    return (
      <div className="space-y-5">
        {backButton}
        <div
          className="animate-pulse rounded-2xl border border-slate-200 bg-white p-6"
          aria-live="polite"
        >
          <span className="sr-only">Loading ground details...</span>
          <div className="h-5 w-20 rounded-full bg-slate-200" />
          <div className="mt-4 h-8 w-2/3 rounded-md bg-slate-200" />
          <div className="mt-2 h-4 w-1/3 rounded-md bg-slate-100" />
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="h-16 rounded-xl bg-slate-100" />
            <div className="h-16 rounded-xl bg-slate-100" />
            <div className="h-16 rounded-xl bg-slate-100" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !ground) {
    return (
      <div className="space-y-5">
        {backButton}
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center"
        >
          <h2 className="text-base font-semibold text-rose-900">
            Could not load ground details
          </h2>
          <p className="mt-1.5 text-sm text-rose-800">
            {error || 'Ground not found.'}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => fetchGroundDetail()}
              className="cursor-pointer rounded-full bg-rose-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-rose-800"
            >
              Try again
            </button>
          </div>
        </div>
      </div>
    );
  }

  const accessBadge = ACCESS_BADGE_STYLES[ground.accessType] ?? {
    label: formatLabel(ground.accessType),
    className: 'bg-slate-100 text-slate-700 ring-slate-200',
  };

  const coordinates = Array.isArray(ground.location?.coordinates)
    ? ground.location.coordinates
    : null;
  const lng = coordinates ? coordinates[0] : null;
  const lat = coordinates ? coordinates[1] : null;

  const liveSummary = ground.liveSummary ?? {};
  const liveCondition = liveSummary.condition ?? null;
  const liveCrowd = liveSummary.crowd ?? null;
  const recentReports = Array.isArray(ground.recentReports)
    ? ground.recentReports
    : [];
  const hasAnyHistory = recentReports.length > 0;
  const latestActiveReport = liveSummary.latestReportId
    ? recentReports.find((report) => report._id === liveSummary.latestReportId)
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {backButton}
        <button
          type="button"
          onClick={() => fetchGroundDetail(undefined, { silent: false })}
          className="cursor-pointer text-sm font-medium text-emerald-700 hover:text-emerald-900 hover:underline"
        >
          Refresh status
        </button>
      </div>

      {refreshWarning && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900"
        >
          {refreshWarning}
        </div>
      )}

      {/* Ground Info Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${accessBadge.className}`}
          >
            {accessBadge.label}
          </span>
          {ground.isDemo && (
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-300">
              Demo
            </span>
          )}
        </div>

        <h2 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {ground.name}
        </h2>

        <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm text-slate-600">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4 shrink-0 text-emerald-700"
            aria-hidden="true"
          >
            <path d="M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11Z" />
            <circle cx="12" cy="10" r="2.5" />
          </svg>
          <span>
            {ground.area}, {ground.city || 'Chennai'}
          </span>
        </p>

        {ground.description && (
          <p className="mt-4 text-sm leading-relaxed text-slate-700">
            {ground.description}
          </p>
        )}

        <dl className="mt-5 grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium text-slate-500">Surface</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">
              {formatLabel(ground.surfaceType)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Pitch</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">
              {formatLabel(ground.pitchType)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Coordinates</dt>
            <dd className="mt-0.5 font-mono text-xs font-medium text-slate-800 sm:text-sm">
              {typeof lat === 'number' && typeof lng === 'number'
                ? `${lat.toFixed(5)}, ${lng.toFixed(5)}`
                : 'Not available'}
            </dd>
          </div>
        </dl>
      </section>

      {/* Live Status Summary */}
      <section
        aria-labelledby="live-status-heading"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3
            id="live-status-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Live status
          </h3>
          {voteFeedback && (
            <span
              role="status"
              className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 ring-1 ring-inset ring-emerald-200"
            >
              {voteFeedback}
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Condition Card */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Condition (3 hr window)
              </h4>
              {liveCondition && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${
                    CONFIDENCE_STYLES[liveCondition.confidence] ??
                    'bg-slate-200 text-slate-700'
                  }`}
                >
                  {liveCondition.confidence} confidence
                </span>
              )}
            </div>

            {liveCondition ? (
              <div className="mt-3 space-y-2">
                <span
                  className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold ring-1 ring-inset ${
                    CONDITION_STYLES[liveCondition.value] ??
                    'bg-slate-100 text-slate-700 ring-slate-200'
                  }`}
                >
                  {formatConditionLabel(liveCondition.value)}
                </span>
                <p className="text-xs text-slate-600">
                  Verified {formatAgeMinutes(liveCondition.ageMinutes)} &middot;{' '}
                  {formatExpiresIn(liveCondition.expiresAt)}
                </p>
                <p className="text-xs text-slate-600">
                  {liveCondition.confirmations}{' '}
                  {liveCondition.confirmations === 1 ? 'confirm' : 'confirms'}{' '}
                  &middot; {liveCondition.disputes}{' '}
                  {liveCondition.disputes === 1 ? 'dispute' : 'disputes'}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-600">
                {hasAnyHistory
                  ? 'Report expired — needs fresh check'
                  : 'Not reported yet'}
              </p>
            )}
          </div>

          {/* Crowd Card */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Crowd (45 min window)
              </h4>
              {liveCrowd && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${
                    CONFIDENCE_STYLES[liveCrowd.confidence] ??
                    'bg-slate-200 text-slate-700'
                  }`}
                >
                  {liveCrowd.confidence} confidence
                </span>
              )}
            </div>

            {liveCrowd ? (
              <div className="mt-3 space-y-2">
                <span
                  className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold ring-1 ring-inset ${
                    CROWD_STYLES[liveCrowd.value] ??
                    'bg-slate-100 text-slate-700 ring-slate-200'
                  }`}
                >
                  {formatCrowdLabel(liveCrowd.value)}
                </span>
                <p className="text-xs text-slate-600">
                  Verified {formatAgeMinutes(liveCrowd.ageMinutes)} &middot;{' '}
                  {formatExpiresIn(liveCrowd.expiresAt)}
                </p>
                <p className="text-xs text-slate-600">
                  {liveCrowd.confirmations}{' '}
                  {liveCrowd.confirmations === 1 ? 'confirm' : 'confirms'}{' '}
                  &middot; {liveCrowd.disputes}{' '}
                  {liveCrowd.disputes === 1 ? 'dispute' : 'disputes'}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-600">
                {hasAnyHistory
                  ? 'Report expired — needs fresh check'
                  : 'Not reported yet'}
              </p>
            )}
          </div>
        </div>

        {latestActiveReport && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-emerald-950">
                Latest active report by{' '}
                <span className="font-semibold">
                  {latestActiveReport.reportedBy?.name || 'Local player'}
                </span>{' '}
                ({formatRelativeAgeFromIso(latestActiveReport.createdAt)})
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={votingReportId === latestActiveReport._id}
                  onClick={() => handleVote(latestActiveReport._id, 'confirm')}
                  className="cursor-pointer rounded-full border border-emerald-300 bg-white px-3 py-1 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Confirm ({latestActiveReport.confirmations})
                </button>
                <button
                  type="button"
                  disabled={votingReportId === latestActiveReport._id}
                  onClick={() => handleVote(latestActiveReport._id, 'dispute')}
                  className="cursor-pointer rounded-full border border-rose-300 bg-white px-3 py-1 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Dispute ({latestActiveReport.disputes})
                </button>
              </div>
            </div>
            {voteErrors[latestActiveReport._id] && (
              <p
                role="alert"
                className="mt-2 text-xs font-medium text-rose-700"
              >
                {voteErrors[latestActiveReport._id]}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Rain & Drying + Usual Busy Pattern */}
      <GroundInsightsSection
        groundId={groundId}
        refreshTrigger={insightsRefreshKey}
      />

      {/* Heading There */}
      <HeadingThereSection
        groundId={groundId}
        headingSummary={ground.headingSummary}
        myHeadingIntent={ground.myHeadingIntent}
        token={token}
        isLoggedIn={isLoggedIn}
        onRequireLogin={onRequireLogin}
        onUnauthorized={onUnauthorized}
        onHeadingUpdated={handleHeadingUpdated}
      />

      {/* Nearby Alternatives */}
      <NearbyAlternativesSection
        groundId={groundId}
        onSelectGround={onSelectGround}
      />

      {/* Boundary Presets */}
      <BoundarySection
        groundId={groundId}
        boundaries={Array.isArray(ground.boundaries) ? ground.boundaries : []}
        lastUsedBoundary={ground.lastUsedBoundary ?? null}
        token={token}
        isLoggedIn={isLoggedIn}
        onRequireLogin={onRequireLogin}
        onUnauthorized={onUnauthorized}
        onBoundaryCreated={handleBoundaryCreated}
        onBoundaryMarkedUsed={handleBoundaryMarkedUsed}
      />

      {/* Gully Rules */}
      <GullyRulesSection
        groundId={groundId}
        rules={Array.isArray(ground.rules) ? ground.rules : []}
        token={token}
        isLoggedIn={isLoggedIn}
        onRequireLogin={onRequireLogin}
        onUnauthorized={onUnauthorized}
        onRuleCreated={handleRuleCreated}
        onRuleUpdated={handleRuleUpdated}
      />

      {/* Report Status Form */}
      <StatusReportForm
        groundId={groundId}
        token={token}
        isLoggedIn={isLoggedIn}
        onRequireLogin={onRequireLogin}
        onUnauthorized={onUnauthorized}
        onReportSubmitted={handleReportSubmitted}
      />

      {/* Recent Reports */}
      <section
        aria-labelledby="recent-reports-heading"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
      >
        <h3
          id="recent-reports-heading"
          className="text-lg font-semibold text-slate-900"
        >
          Recent reports
        </h3>

        {recentReports.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">
            No status reports submitted for this ground yet.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {recentReports.map((report) => {
              const voteError = voteErrors[report._id];
              const isVoting = votingReportId === report._id;

              return (
                <li
                  key={report._id}
                  className={`rounded-xl border p-4 ${
                    report.isExpired
                      ? 'border-slate-200 bg-slate-50/70'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                        CONDITION_STYLES[report.condition] ??
                        'bg-slate-100 text-slate-700 ring-slate-200'
                      }`}
                    >
                      {formatConditionLabel(report.condition)}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                        CROWD_STYLES[report.crowd] ??
                        'bg-slate-100 text-slate-700 ring-slate-200'
                      }`}
                    >
                      Crowd: {formatCrowdLabel(report.crowd)}
                    </span>

                    {report.isExpired ? (
                      <span className="inline-flex items-center rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        Expired
                      </span>
                    ) : (
                      <>
                        {report.isConditionExpired && (
                          <span className="inline-flex items-center rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                            Condition expired
                          </span>
                        )}
                        {report.isCrowdExpired && (
                          <span className="inline-flex items-center rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                            Crowd expired
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  {report.note && (
                    <p className="mt-2.5 text-sm text-slate-700">
                      {report.note}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      Reported by{' '}
                      <span className="font-medium text-slate-700">
                        {report.reportedBy?.name || 'Local player'}
                      </span>{' '}
                      &middot; {formatRelativeAgeFromIso(report.createdAt)}{' '}
                      <span className="hidden sm:inline">
                        ({formatTimestamp(report.createdAt)})
                      </span>
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isVoting}
                        onClick={() => handleVote(report._id, 'confirm')}
                        className="cursor-pointer rounded-full border border-emerald-200 bg-emerald-50/70 px-3 py-1 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Confirm ({report.confirmations})
                      </button>
                      <button
                        type="button"
                        disabled={isVoting}
                        onClick={() => handleVote(report._id, 'dispute')}
                        className="cursor-pointer rounded-full border border-rose-200 bg-rose-50/70 px-3 py-1 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Dispute ({report.disputes})
                      </button>
                    </div>
                  </div>

                  {voteError && (
                    <p
                      role="alert"
                      className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-800"
                    >
                      {voteError}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
