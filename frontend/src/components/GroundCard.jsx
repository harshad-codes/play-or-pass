const ACCESS_BADGE_STYLES = {
  public: {
    label: 'Public',
    className: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  },
  college: {
    label: 'College',
    className: 'bg-sky-50 text-sky-800 ring-sky-200',
  },
  'permission-needed': {
    label: 'Permission needed',
    className: 'bg-amber-50 text-amber-800 ring-amber-200',
  },
  restricted: {
    label: 'Restricted',
    className: 'bg-rose-50 text-rose-800 ring-rose-200',
  },
};

function formatLabel(value) {
  if (!value) {
    return 'Unknown';
  }
  return value
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export default function GroundCard({ ground }) {
  const accessBadge = ACCESS_BADGE_STYLES[ground.accessType] ?? {
    label: formatLabel(ground.accessType),
    className: 'bg-slate-100 text-slate-700 ring-slate-200',
  };

  return (
    <article className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm">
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

      <h2 className="mt-3 text-lg font-semibold leading-snug text-slate-900">
        {ground.name}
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

      <div className="mt-auto pt-4">
        <div className="flex items-center gap-2 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-600">
          <span
            className="h-2 w-2 shrink-0 rounded-full bg-slate-400"
            aria-hidden="true"
          />
          <span>
            <span className="font-medium text-slate-700">Live status:</span> Not
            reported yet
          </span>
        </div>
      </div>
    </article>
  );
}
