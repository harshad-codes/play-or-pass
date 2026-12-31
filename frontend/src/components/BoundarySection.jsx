import { useState } from 'react';
import { apiUrl } from '../utils/api.js';
import {
  formatRelativeAgeFromIso,
  formatTimestamp,
} from '../utils/statusFormat.js';
import BoundaryPolygonCanvas from './BoundaryPolygonCanvas.jsx';

const PRESET_TYPE_OPTIONS = [
  { value: 'tennis-ball', label: 'Tennis ball' },
  { value: 'leather-ball', label: 'Leather ball' },
  { value: 'small-sided', label: 'Small sided' },
  { value: 'custom', label: 'Custom' },
];

const PRESET_TYPE_LABELS = {
  'tennis-ball': 'Tennis ball',
  'leather-ball': 'Leather ball',
  'small-sided': 'Small sided',
  custom: 'Custom',
};

const MAX_NAME_LENGTH = 60;
const MAX_DESCRIPTION_LENGTH = 300;
const MAX_LANDMARKS = 8;
const MAX_LANDMARK_LENGTH = 80;

function BoundaryCard({
  boundary,
  isLastUsed,
  markingUsed,
  onMarkUsed,
  markError,
}) {
  const hasPolygon =
    Array.isArray(boundary.polygonPoints) && boundary.polygonPoints.length >= 3;

  return (
    <article
      className={`rounded-xl border p-4 ${
        isLastUsed
          ? 'border-emerald-300 bg-emerald-50/60'
          : 'border-slate-200 bg-slate-50/60'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {isLastUsed && (
            <span className="inline-flex items-center rounded-full bg-emerald-800 px-2.5 py-0.5 text-xs font-semibold text-white">
              Last used boundary
            </span>
          )}
          <span className="inline-flex items-center rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-300">
            {PRESET_TYPE_LABELS[boundary.presetType] ?? boundary.presetType}
          </span>
        </div>

        <button
          type="button"
          disabled={markingUsed}
          onClick={() => onMarkUsed(boundary._id)}
          className="cursor-pointer rounded-full border border-emerald-300 bg-white px-3 py-1 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {markingUsed ? 'Saving...' : 'We used this today'}
        </button>
      </div>

      <h4 className="mt-2.5 text-base font-semibold text-slate-900">
        {boundary.name}
      </h4>

      <p className="mt-1 text-xs text-slate-600">
        {boundary.lastUsedAt ? (
          <>
            Last used{' '}
            <span className="font-medium text-slate-800">
              {formatRelativeAgeFromIso(boundary.lastUsedAt)}
            </span>{' '}
            ({formatTimestamp(boundary.lastUsedAt)})
            {boundary.lastUsedBy?.name ? ` by ${boundary.lastUsedBy.name}` : ''}
          </>
        ) : (
          <span>Not marked as used yet</span>
        )}
        {' · '}Added by{' '}
        <span className="font-medium text-slate-800">
          {boundary.createdBy?.name || 'Local player'}
        </span>
      </p>

      {boundary.description && (
        <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
          {boundary.description}
        </p>
      )}

      {Array.isArray(boundary.landmarks) && boundary.landmarks.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-semibold text-slate-700">Landmarks</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-slate-700">
            {boundary.landmarks.map((landmark, index) => (
              <li key={`${landmark}-${index}`}>{landmark}</li>
            ))}
          </ul>
        </div>
      )}

      {hasPolygon && (
        <div className="mt-3">
          <BoundaryPolygonCanvas points={boundary.polygonPoints} />
        </div>
      )}

      {markError && (
        <p
          role="alert"
          className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-800"
        >
          {markError}
        </p>
      )}
    </article>
  );
}

export default function BoundarySection({
  groundId,
  boundaries = [],
  lastUsedBoundary = null,
  token,
  isLoggedIn,
  onRequireLogin,
  onUnauthorized,
  onBoundaryCreated,
  onBoundaryMarkedUsed,
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [presetType, setPresetType] = useState('tennis-ball');
  const [description, setDescription] = useState('');
  const [landmarksText, setLandmarksText] = useState('');
  const [polygonPoints, setPolygonPoints] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [errorDetails, setErrorDetails] = useState([]);
  const [feedback, setFeedback] = useState('');
  const [markingBoundaryId, setMarkingBoundaryId] = useState(null);
  const [markErrors, setMarkErrors] = useState({});

  const otherBoundaries = lastUsedBoundary
    ? boundaries.filter((item) => item._id !== lastUsedBoundary._id)
    : boundaries;

  function handleToggleForm() {
    setFeedback('');
    setErrorMessage('');
    setErrorDetails([]);

    if (!formOpen && (!isLoggedIn || !token)) {
      onRequireLogin('Login or register is required to add a boundary.');
      return;
    }

    setFormOpen((open) => !open);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage('');
    setErrorDetails([]);
    setFeedback('');

    if (!isLoggedIn || !token) {
      onRequireLogin('Login or register is required to add a boundary.');
      return;
    }

    const trimmedName = name.trim();
    const trimmedDescription = description.trim();
    const landmarks = landmarksText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const details = [];
    if (!trimmedName) {
      details.push('Boundary name is required.');
    } else if (trimmedName.length > MAX_NAME_LENGTH) {
      details.push(`Boundary name must be at most ${MAX_NAME_LENGTH} characters.`);
    }

    if (trimmedDescription.length > MAX_DESCRIPTION_LENGTH) {
      details.push(
        `Description must be at most ${MAX_DESCRIPTION_LENGTH} characters.`
      );
    }

    if (landmarks.length > MAX_LANDMARKS) {
      details.push(`You can add at most ${MAX_LANDMARKS} landmarks.`);
    }
    if (landmarks.some((line) => line.length > MAX_LANDMARK_LENGTH)) {
      details.push(
        `Each landmark must be at most ${MAX_LANDMARK_LENGTH} characters.`
      );
    }

    if (
      polygonPoints.length > 0 &&
      (polygonPoints.length < 3 || polygonPoints.length > 20)
    ) {
      details.push(
        'Traced polygon must either be empty (0 points) or have 3 to 20 points.'
      );
    }

    if (details.length > 0) {
      setErrorMessage('Please fix the fields below before saving.');
      setErrorDetails(details);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(apiUrl(`/grounds/${groundId}/boundaries`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: trimmedName,
          presetType,
          description: trimmedDescription,
          landmarks,
          polygonPoints,
        }),
      });

      if (response.status === 401) {
        onUnauthorized(
          'Your session expired. Please log in again to add a boundary.'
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
        setErrorMessage(
          data?.error || `Could not save boundary (status ${response.status}).`
        );
        setErrorDetails(Array.isArray(data?.details) ? data.details : []);
        return;
      }

      setName('');
      setPresetType('tennis-ball');
      setDescription('');
      setLandmarksText('');
      setPolygonPoints([]);
      setFormOpen(false);
      setFeedback('Boundary preset added.');
      onBoundaryCreated?.(data.boundary);
    } catch {
      setErrorMessage(
        'Unable to reach the server. Please check that the backend is running and reachable.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMarkUsed(boundaryId) {
    setFeedback('');
    setMarkErrors((prev) => {
      const next = { ...prev };
      delete next[boundaryId];
      return next;
    });

    if (!isLoggedIn || !token) {
      onRequireLogin(
        'Login or register is required to mark a boundary as used.'
      );
      return;
    }

    setMarkingBoundaryId(boundaryId);
    try {
      const response = await fetch(apiUrl(`/boundaries/${boundaryId}/use`), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.status === 401) {
        onUnauthorized(
          'Your session expired. Please log in again to mark a boundary as used.'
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
        setMarkErrors((prev) => ({
          ...prev,
          [boundaryId]:
            data?.error ||
            `Could not mark boundary as used (status ${response.status}).`,
        }));
        return;
      }

      setFeedback('Marked as last used boundary.');
      onBoundaryMarkedUsed?.(data.boundary);
    } catch {
      setMarkErrors((prev) => ({
        ...prev,
        [boundaryId]:
          'Unable to reach the server. Please check that the backend is running and reachable.',
      }));
    } finally {
      setMarkingBoundaryId(null);
    }
  }

  const landmarksCount = landmarksText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean).length;

  return (
    <section
      aria-labelledby="boundary-section-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3
            id="boundary-section-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Boundary presets
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Manual landmarks and traced shapes (not GPS coordinates or to scale).
          </p>
        </div>

        <button
          type="button"
          onClick={handleToggleForm}
          className="cursor-pointer rounded-full border border-emerald-300 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100"
        >
          {formOpen ? 'Close form' : 'Add boundary'}
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-medium text-emerald-900"
        >
          {feedback}
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="mt-4 space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4"
        >
          <h4 className="text-sm font-semibold text-slate-900">
            Add a boundary preset
          </h4>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
            >
              <p className="font-medium">{errorMessage}</p>
              {errorDetails.length > 0 && (
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-rose-700">
                  {errorDetails.map((detail) => (
                    <li key={detail}>{detail}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="boundary-name"
                className="text-xs font-medium text-slate-700"
              >
                Boundary name <span className="text-rose-600">*</span>
              </label>
              <span className="text-[11px] text-slate-500">
                {name.length} / {MAX_NAME_LENGTH}
              </span>
            </div>
            <input
              id="boundary-name"
              type="text"
              maxLength={MAX_NAME_LENGTH}
              disabled={submitting}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g., Tennis-ball evening boundary"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60"
            />
          </div>

          <fieldset disabled={submitting}>
            <legend className="text-xs font-medium text-slate-700">
              Preset type <span className="text-rose-600">*</span>
            </legend>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {PRESET_TYPE_OPTIONS.map((option) => {
                const isSelected = presetType === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setPresetType(option.value)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                      isSelected
                        ? 'bg-emerald-800 text-white'
                        : 'border border-slate-300 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="boundary-description"
                className="text-xs font-medium text-slate-700"
              >
                Description <span className="text-slate-400">(optional)</span>
              </label>
              <span className="text-[11px] text-slate-500">
                {description.length} / {MAX_DESCRIPTION_LENGTH}
              </span>
            </div>
            <textarea
              id="boundary-description"
              rows={2}
              maxLength={MAX_DESCRIPTION_LENGTH}
              disabled={submitting}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Short notes about the playing area..."
              className="mt-1 w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="boundary-landmarks"
                className="text-xs font-medium text-slate-700"
              >
                Landmarks <span className="text-slate-400">(one per line, optional)</span>
              </label>
              <span className="text-[11px] text-slate-500">
                {landmarksCount} / {MAX_LANDMARKS}
              </span>
            </div>
            <textarea
              id="boundary-landmarks"
              rows={3}
              disabled={submitting}
              value={landmarksText}
              onChange={(event) => setLandmarksText(event.target.value)}
              placeholder={'Tree on leg side = four\nWall on full = six\nRoad = out'}
              className="mt-1 w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60"
            />
          </div>

          <BoundaryPolygonCanvas
            points={polygonPoints}
            editable
            disabled={submitting}
            onAddPoint={(point) => setPolygonPoints((prev) => [...prev, point])}
            onUndo={() => setPolygonPoints((prev) => prev.slice(0, -1))}
            onClear={() => setPolygonPoints([])}
          />

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="cursor-pointer rounded-xl bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {submitting ? 'Saving boundary...' : 'Save boundary'}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => setFormOpen(false)}
              className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {boundaries.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">
          No boundary added yet. Local players can add the boundary they use
          here.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {lastUsedBoundary && (
            <BoundaryCard
              boundary={lastUsedBoundary}
              isLastUsed
              markingUsed={markingBoundaryId === lastUsedBoundary._id}
              onMarkUsed={handleMarkUsed}
              markError={markErrors[lastUsedBoundary._id]}
            />
          )}

          {otherBoundaries.map((boundary) => (
            <BoundaryCard
              key={boundary._id}
              boundary={boundary}
              isLastUsed={false}
              markingUsed={markingBoundaryId === boundary._id}
              onMarkUsed={handleMarkUsed}
              markError={markErrors[boundary._id]}
            />
          ))}
        </div>
      )}
    </section>
  );
}
