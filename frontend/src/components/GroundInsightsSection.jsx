import { useCallback, useEffect, useState } from 'react';
import { apiUrl } from '../utils/api.js';
import { formatTimestamp } from '../utils/statusFormat.js';

const DRYING_BADGE_STYLES = {
  'likely-dry': {
    label: 'Likely dry',
    className: 'bg-emerald-100 text-emerald-900 ring-emerald-200',
  },
  'may-be-wet': {
    label: 'May be wet',
    className: 'bg-amber-100 text-amber-900 ring-amber-200',
  },
  'likely-wet': {
    label: 'Likely wet',
    className: 'bg-orange-100 text-orange-900 ring-orange-200',
  },
  'waterlogged-risk': {
    label: 'Waterlogged risk',
    className: 'bg-rose-100 text-rose-900 ring-rose-200',
  },
  unknown: {
    label: 'Unknown',
    className: 'bg-slate-200 text-slate-800 ring-slate-300',
  },
};

const CONFIDENCE_STYLES = {
  high: 'bg-emerald-100 text-emerald-900',
  medium: 'bg-amber-100 text-amber-900',
  low: 'bg-slate-200 text-slate-700',
};

function getCrowdBarColor(avgScore) {
  if (avgScore < 0.5) return 'bg-emerald-500';
  if (avgScore < 1.5) return 'bg-sky-500';
  if (avgScore < 2.5) return 'bg-amber-500';
  return 'bg-rose-500';
}

export default function GroundInsightsSection({ groundId, refreshTrigger = 0 }) {
  const [insights, setInsights] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const fetchInsights = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');

      try {
        const response = await fetch(apiUrl(`/grounds/${groundId}/insights`), {
          cache: 'no-store',
          signal,
        });

        let data = null;
        try {
          data = await response.json();
        } catch {
          data = null;
        }

        if (!response.ok) {
          throw new Error(
            data?.error ||
              `Could not load ground insights (status ${response.status}).`
          );
        }

        setInsights(data);
      } catch (err) {
        if (err.name === 'AbortError') {
          return;
        }
        setInsights(null);
        setError(
          err.message ||
            'Unable to load weather and busy pattern insights. Please check that the backend is reachable.'
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [groundId]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchInsights(controller.signal);
    return () => controller.abort();
  }, [fetchInsights, reloadKey, refreshTrigger]);

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" aria-live="polite">
        <span className="sr-only">Loading rain and busy pattern insights...</span>
        {[1, 2].map((item) => (
          <div
            key={item}
            className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
            aria-hidden="true"
          >
            <div className="h-5 w-1/3 rounded bg-slate-200" />
            <div className="mt-4 h-16 rounded-xl bg-slate-100" />
            <div className="mt-3 h-4 w-2/3 rounded bg-slate-100" />
          </div>
        ))}
      </div>
    );
  }

  if (error || !insights) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-center"
      >
        <p className="text-sm font-medium text-rose-900">
          {error || 'Could not load rain and busy pattern insights.'}
        </p>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="mt-3 cursor-pointer rounded-full bg-rose-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
        >
          Try again
        </button>
      </div>
    );
  }

  const { weather, drying, busyPattern } = insights;
  const dryingBadge = DRYING_BADGE_STYLES[drying?.dryingLevel] ??
    DRYING_BADGE_STYLES.unknown;
  const insufficient =
    !busyPattern ||
    busyPattern.totalReports < 5 ||
    Boolean(busyPattern.message);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Rain & drying card */}
      <section
        aria-labelledby="rain-drying-heading"
        className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3
            id="rain-drying-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Rain &amp; drying
          </h3>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${dryingBadge.className}`}
          >
            {dryingBadge.label}
          </span>
        </div>

        {weather ? (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5">
              <span className="text-lg font-bold text-slate-900">
                {typeof weather.currentTempC === 'number'
                  ? `${weather.currentTempC.toFixed(1)} °C`
                  : 'Temp N/A'}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
                  weather.rainingNow
                    ? 'bg-sky-50 text-sky-800 ring-sky-200'
                    : 'bg-emerald-50 text-emerald-800 ring-emerald-200'
                }`}
              >
                {weather.rainingNow ? 'Raining now' : 'Not raining now'}
              </span>
            </div>

            <dl className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
              <div className="rounded-xl bg-slate-50 p-2.5">
                <dt className="text-slate-500">Last 24h</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {weather.rainLast24hMm.toFixed(1)} mm
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-2.5">
                <dt className="text-slate-500">Last 48h</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {weather.rainLast48hMm.toFixed(1)} mm
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-2.5">
                <dt className="text-slate-500">Next 6h</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {weather.rainNext6hMm.toFixed(1)} mm
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-2.5">
                <dt className="text-slate-500">Chance (6h)</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {typeof weather.maxRainProbabilityNext6h === 'number'
                    ? `${weather.maxRainProbabilityNext6h}%`
                    : 'N/A'}
                </dd>
              </div>
            </dl>
          </div>
        ) : (
          <p className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-3 text-xs text-slate-600">
            Weather data is temporarily unavailable. Check live player reports
            for current ground condition.
          </p>
        )}

        {drying?.estimatedDryBy && (
          <p className="mt-3 text-xs font-medium text-slate-800">
            Estimated dry by:{' '}
            <span className="font-semibold">
              {formatTimestamp(drying.estimatedDryBy)}
            </span>
          </p>
        )}

        {Array.isArray(drying?.reasons) && drying.reasons.length > 0 && (
          <ul className="mt-2.5 list-disc space-y-1 pl-4 text-xs text-slate-600">
            {drying.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        )}

        <p className="mt-auto pt-4 text-[11px] text-slate-500">
          Estimate only — check live reports before travelling.
          {weather?.source ? ` Weather source: ${weather.source}.` : ''}
        </p>
      </section>

      {/* Usual busy pattern card */}
      <section
        aria-labelledby="busy-pattern-heading"
        className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3
            id="busy-pattern-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Usual busy pattern
          </h3>
          {busyPattern && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                CONFIDENCE_STYLES[busyPattern.patternConfidence] ??
                'bg-slate-200 text-slate-700'
              }`}
            >
              {busyPattern.patternConfidence} confidence
            </span>
          )}
        </div>

        <p className="mt-1 text-xs text-slate-500">
          Based on {busyPattern?.totalReports ?? 0}{' '}
          {busyPattern?.totalReports === 1 ? 'report' : 'reports'} in the last{' '}
          {busyPattern?.windowDays ?? 28} days (IST hours).
        </p>

        {insufficient ? (
          <div className="mt-4 flex-1 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center">
            <p className="text-sm font-medium text-slate-800">
              {busyPattern?.message ||
                'Not enough reports yet to show a usual pattern.'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {busyPattern?.totalReports ?? 0} of 5 minimum reports collected.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
              <div className="rounded-xl bg-rose-50/70 p-2.5 ring-1 ring-inset ring-rose-100">
                <p className="font-semibold text-rose-900">Busiest hours</p>
                <p className="mt-0.5 text-rose-800">
                  {busyPattern.busiestHours.length > 0
                    ? busyPattern.busiestHours
                        .map((item) => item.label)
                        .join(', ')
                    : 'Need 2+ reports in an hour'}
                </p>
              </div>
              <div className="rounded-xl bg-emerald-50/70 p-2.5 ring-1 ring-inset ring-emerald-100">
                <p className="font-semibold text-emerald-900">Quietest hours</p>
                <p className="mt-0.5 text-emerald-800">
                  {busyPattern.quietestHours.length > 0
                    ? busyPattern.quietestHours
                        .map((item) => item.label)
                        .join(', ')
                    : 'Need 2+ reports in an hour'}
                </p>
              </div>
            </div>

            <ul className="space-y-2">
              {busyPattern.hourly.map((bucket) => {
                const widthPct = Math.max(
                  8,
                  Math.round((bucket.avgCrowdScore / 3) * 100)
                );
                return (
                  <li
                    key={bucket.hour}
                    className="grid grid-cols-[54px_1fr_auto] items-center gap-2.5 text-xs"
                  >
                    <span className="font-medium text-slate-700">
                      {bucket.label}
                    </span>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${getCrowdBarColor(
                          bucket.avgCrowdScore
                        )}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <span className="text-right text-[11px] text-slate-600">
                      {bucket.crowdLabel} (n={bucket.sampleCount})
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
