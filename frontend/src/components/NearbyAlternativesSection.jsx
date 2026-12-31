import { useCallback, useEffect, useState } from 'react';
import { apiUrl } from '../utils/api.js';
import {
  ACCESS_BADGE_STYLES,
  CONDITION_STYLES,
  CROWD_STYLES,
  formatConditionLabel,
  formatCrowdLabel,
  formatLabel,
} from '../utils/statusFormat.js';

const RADIUS_OPTIONS = [5, 10, 25];
const BEST_PICK_MIN_SCORE = 60;

function getScoreBadgeClass(score) {
  if (score >= 70) {
    return 'bg-emerald-100 text-emerald-900 ring-emerald-200';
  }
  if (score >= 45) {
    return 'bg-amber-100 text-amber-900 ring-amber-200';
  }
  return 'bg-slate-200 text-slate-800 ring-slate-300';
}

export default function NearbyAlternativesSection({
  groundId,
  onSelectGround,
}) {
  const [radiusKm, setRadiusKm] = useState(10);
  const [userLocation, setUserLocation] = useState(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');

  const [alternatives, setAlternatives] = useState([]);
  const [distanceFrom, setDistanceFrom] = useState('this ground');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const fetchAlternatives = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');

      try {
        const params = new URLSearchParams();
        params.set('radiusKm', String(radiusKm));
        if (userLocation) {
          params.set('lat', String(userLocation.lat));
          params.set('lng', String(userLocation.lng));
        }

        const response = await fetch(
          apiUrl(`/grounds/${groundId}/alternatives?${params.toString()}`),
          {
            cache: 'no-store',
            signal,
          }
        );

        let data = null;
        try {
          data = await response.json();
        } catch {
          data = null;
        }

        if (!response.ok) {
          throw new Error(
            data?.error ||
              `Could not load nearby alternatives (status ${response.status}).`
          );
        }

        setAlternatives(
          Array.isArray(data?.alternatives) ? data.alternatives : []
        );
        setDistanceFrom(data?.distanceFrom || 'this ground');
      } catch (err) {
        if (err.name === 'AbortError') {
          return;
        }
        setAlternatives([]);
        setError(
          err.message ||
            'Unable to load nearby alternatives. Please check that the backend is reachable.'
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [groundId, radiusKm, userLocation]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchAlternatives(controller.signal);
    return () => controller.abort();
  }, [fetchAlternatives, reloadKey]);

  function handleUseMyLocation() {
    setLocationError('');

    if (!navigator.geolocation) {
      setLocationError(
        'Geolocation is not supported in this browser. Keeping distances from this ground.'
      );
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        // Coordinates stay in memory for this request only and are never saved elsewhere.
        setUserLocation({
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
        });
        setLocating(false);
      },
      (geoError) => {
        setLocating(false);
        if (geoError.code === 1) {
          setLocationError(
            'Location permission was denied. Keeping distances from this ground.'
          );
        } else if (geoError.code === 2) {
          setLocationError(
            'Current location is unavailable. Keeping distances from this ground.'
          );
        } else if (geoError.code === 3) {
          setLocationError(
            'Location request timed out. Keeping distances from this ground.'
          );
        } else {
          setLocationError(
            'Could not get your location. Keeping distances from this ground.'
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  }

  const topPick = alternatives[0] ?? null;
  const hasStrongTopPick = Boolean(
    topPick && topPick.score >= BEST_PICK_MIN_SCORE
  );

  return (
    <section
      aria-labelledby="nearby-alternatives-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3
            id="nearby-alternatives-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Nearby alternatives
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Ranked by live condition, crowd, heading intents, distance (
            {distanceFrom === 'you' ? 'from you' : 'from this ground'}), and
            access type. Restricted grounds are excluded.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {userLocation ? (
            <button
              type="button"
              onClick={() => {
                setUserLocation(null);
                setLocationError('');
              }}
              className="cursor-pointer rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
            >
              Reset to ground distance
            </button>
          ) : (
            <button
              type="button"
              disabled={locating}
              onClick={handleUseMyLocation}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-emerald-300 bg-white px-3 py-1 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-3.5 w-3.5"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="7" />
                <circle cx="12" cy="12" r="2" />
                <path d="M12 2v3" />
                <path d="M12 19v3" />
                <path d="M2 12h3" />
                <path d="M19 12h3" />
              </svg>
              {locating ? 'Locating...' : 'Use my location'}
            </button>
          )}
        </div>
      </div>

      {/* Radius filter chips */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-600">Radius:</span>
        <div
          role="group"
          aria-label="Alternatives search radius"
          className="flex flex-wrap gap-2"
        >
          {RADIUS_OPTIONS.map((km) => {
            const isSelected = radiusKm === km;
            return (
              <button
                key={km}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setRadiusKm(km)}
                className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  isSelected
                    ? 'bg-emerald-800 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50'
                }`}
              >
                {km} km
              </button>
            );
          })}
        </div>
      </div>

      {locationError && (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
        >
          {locationError}
        </p>
      )}

      {loading && (
        <div className="mt-4 space-y-3" aria-live="polite">
          <span className="sr-only">Loading nearby alternatives...</span>
          {[1, 2].map((item) => (
            <div
              key={item}
              className="animate-pulse rounded-xl border border-slate-200 bg-slate-50 p-4"
              aria-hidden="true"
            >
              <div className="h-5 w-1/2 rounded bg-slate-200" />
              <div className="mt-2 h-4 w-1/3 rounded bg-slate-100" />
              <div className="mt-3 h-6 w-3/4 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      )}

      {!loading && error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-center"
        >
          <p className="text-sm font-medium text-rose-900">{error}</p>
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="mt-3 cursor-pointer rounded-full bg-rose-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
          >
            Try again
          </button>
        </div>
      )}

      {!loading && !error && alternatives.length === 0 && (
        <p className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">
          No other approved grounds within {radiusKm} km yet.
        </p>
      )}

      {!loading && !error && alternatives.length > 0 && (
        <div className="mt-4 space-y-3">
          {!hasStrongTopPick && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
              No strong alternative right now — statuses may be unknown or
              grounds busy/wet.
            </div>
          )}

          <ul className="space-y-3">
            {alternatives.map((alt, index) => {
              const rank = index + 1;
              const isBestPick = rank === 1 && alt.score >= BEST_PICK_MIN_SCORE;
              const accessBadge = ACCESS_BADGE_STYLES[alt.accessType] ?? {
                label: formatLabel(alt.accessType),
                className: 'bg-slate-100 text-slate-700 ring-slate-200',
              };
              const conditionValue = alt.liveSummary?.condition?.value ?? null;
              const crowdValue = alt.liveSummary?.crowd?.value ?? null;
              const headingCount = alt.headingSummary?.count ?? 0;

              return (
                <li
                  key={alt._id}
                  className={`rounded-xl border p-4 ${
                    isBestPick
                      ? 'border-emerald-300 bg-emerald-50/60'
                      : 'border-slate-200 bg-slate-50/50'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full bg-slate-900 px-2 text-xs font-bold text-white">
                        #{rank}
                      </span>
                      {isBestPick && (
                        <span className="inline-flex items-center rounded-full bg-emerald-800 px-2.5 py-0.5 text-xs font-semibold text-white">
                          Best alternative now
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${accessBadge.className}`}
                      >
                        {accessBadge.label}
                      </span>
                      {alt.isDemo && (
                        <span className="inline-flex items-center rounded-full bg-white px-2 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-300">
                          Demo
                        </span>
                      )}
                    </div>

                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${getScoreBadgeClass(
                        alt.score
                      )}`}
                    >
                      Score {alt.score}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <h4 className="text-base font-semibold text-slate-900">
                        {alt.name}
                      </h4>
                      <p className="text-xs text-slate-600">
                        {alt.area}, {alt.city || 'Chennai'} &middot;{' '}
                        <span className="font-medium text-slate-800">
                          {alt.distanceKm.toFixed(1)} km{' '}
                          {distanceFrom === 'you'
                            ? 'from you'
                            : 'from this ground'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                    {conditionValue ? (
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 font-medium ring-1 ring-inset ${
                          CONDITION_STYLES[conditionValue] ??
                          'bg-slate-100 text-slate-700 ring-slate-200'
                        }`}
                      >
                        {formatConditionLabel(conditionValue)}
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-slate-200 px-2 py-0.5 text-slate-700">
                        Condition unknown
                      </span>
                    )}

                    {crowdValue ? (
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 font-medium ring-1 ring-inset ${
                          CROWD_STYLES[crowdValue] ??
                          'bg-slate-100 text-slate-700 ring-slate-200'
                        }`}
                      >
                        Crowd: {formatCrowdLabel(crowdValue)}
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-slate-200 px-2 py-0.5 text-slate-700">
                        Crowd unknown
                      </span>
                    )}

                    {headingCount > 0 && (
                      <span className="inline-flex items-center rounded-full bg-teal-50 px-2 py-0.5 font-medium text-teal-800 ring-1 ring-inset ring-teal-200">
                        {headingCount} heading there
                      </span>
                    )}
                  </div>

                  {((alt.reasons && alt.reasons.length > 0) ||
                    (alt.warnings && alt.warnings.length > 0)) && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
                      {alt.reasons?.map((reason) => (
                        <span
                          key={`r-${reason}`}
                          className="rounded-md bg-white px-2 py-0.5 text-slate-700 ring-1 ring-inset ring-slate-200"
                        >
                          {reason}
                        </span>
                      ))}
                      {alt.warnings?.map((warning) => (
                        <span
                          key={`w-${warning}`}
                          className="rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-900 ring-1 ring-inset ring-amber-200"
                        >
                          {warning}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() => onSelectGround?.(alt._id)}
                      className="cursor-pointer rounded-xl border border-emerald-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100"
                    >
                      View ground
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
