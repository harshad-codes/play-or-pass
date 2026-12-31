import {
  ACCESS_BADGE_STYLES,
  CONDITION_STYLES,
  CONFIDENCE_STYLES,
  CROWD_STYLES,
  formatAgeMinutes,
  formatConditionLabel,
  formatCrowdLabel,
  formatLabel,
} from '../utils/statusFormat.js';

export default function GroundCard({ ground, onSelect }) {
  const accessBadge = ACCESS_BADGE_STYLES[ground.accessType] ?? {
    label: formatLabel(ground.accessType),
    className: 'bg-slate-100 text-slate-700 ring-slate-200',
  };

  const liveSummary = ground.liveSummary;
  const liveCondition = liveSummary?.condition ?? null;
  const liveCrowd = liveSummary?.crowd ?? null;
  const hasLiveStatus = Boolean(liveCondition || liveCrowd);
  const headingCount = ground.headingSummary?.count ?? 0;

  const primaryMetric = liveCondition || liveCrowd;

  return (
    <article className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:border-emerald-300 hover:shadow-sm">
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
        {headingCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800 ring-1 ring-inset ring-teal-200">
            <span
              className="h-1.5 w-1.5 rounded-full bg-teal-600"
              aria-hidden="true"
            />
            {headingCount} heading there
          </span>
        )}
      </div>

      <h2 className="mt-3 text-lg font-semibold leading-snug text-slate-900">
        <button
          type="button"
          onClick={() => onSelect?.(ground)}
          className="cursor-pointer text-left transition-colors hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          {ground.name}
        </button>
      </h2>

      <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-slate-600">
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

      <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
        <div>
          <dt className="font-medium text-slate-500">Surface</dt>
          <dd className="mt-0.5 font-semibold text-slate-900">
            {formatLabel(ground.surfaceType)}
          </dd>
        </div>
        <div>
          <dt className="font-medium text-slate-500">Pitch</dt>
          <dd className="mt-0.5 font-semibold text-slate-900">
            {formatLabel(ground.pitchType)}
          </dd>
        </div>
      </dl>

      {ground.description && (
        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          {ground.description}
        </p>
      )}

      <div className="mt-auto space-y-3 pt-4">
        {hasLiveStatus ? (
          <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {liveCondition ? (
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 font-medium ring-1 ring-inset ${
                    CONDITION_STYLES[liveCondition.value] ??
                    'bg-slate-100 text-slate-700 ring-slate-200'
                  }`}
                >
                  {formatConditionLabel(liveCondition.value)}
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
                  Condition expired
                </span>
              )}

              {liveCrowd ? (
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 font-medium ring-1 ring-inset ${
                    CROWD_STYLES[liveCrowd.value] ??
                    'bg-slate-100 text-slate-700 ring-slate-200'
                  }`}
                >
                  Crowd: {formatCrowdLabel(liveCrowd.value)}
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
                  Crowd expired
                </span>
              )}
            </div>

            {primaryMetric && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                <span>{formatAgeMinutes(primaryMetric.ageMinutes)}</span>
                <span
                  className={`rounded-full px-2 py-0.5 font-semibold capitalize ${
                    CONFIDENCE_STYLES[primaryMetric.confidence] ??
                    'bg-slate-200 text-slate-700'
                  }`}
                >
                  {primaryMetric.confidence} confidence
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-600">
            <span
              className="h-2 w-2 shrink-0 rounded-full bg-slate-400"
              aria-hidden="true"
            />
            <span>
              <span className="font-medium text-slate-700">Live status:</span>{' '}
              Not reported yet
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={() => onSelect?.(ground)}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-sm font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          View details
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
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
        </button>
      </div>
    </article>
  );
}
