import { useState } from 'react';
import { apiUrl } from '../utils/api.js';
import { CONDITION_OPTIONS, CROWD_OPTIONS } from '../utils/statusFormat.js';

const MAX_NOTE_LENGTH = 160;

export default function StatusReportForm({
  groundId,
  token,
  isLoggedIn,
  onRequireLogin,
  onUnauthorized,
  onReportSubmitted,
}) {
  const [condition, setCondition] = useState('');
  const [crowd, setCrowd] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [errorDetails, setErrorDetails] = useState([]);
  const [successMessage, setSuccessMessage] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage('');
    setErrorDetails([]);
    setSuccessMessage('');

    if (!isLoggedIn || !token) {
      onRequireLogin('Login or register is required to report ground status.');
      return;
    }

    const details = [];
    if (!condition) {
      details.push('Please select a condition status.');
    }
    if (!crowd) {
      details.push('Please select a crowd level.');
    }
    const trimmedNote = note.trim();
    if (trimmedNote.length > MAX_NOTE_LENGTH) {
      details.push(`Note must be at most ${MAX_NOTE_LENGTH} characters.`);
    }

    if (details.length > 0) {
      setErrorMessage('Please complete the required status fields.');
      setErrorDetails(details);
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch(apiUrl(`/grounds/${groundId}/reports`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          condition,
          crowd,
          note: trimmedNote,
        }),
      });

      if (response.status === 401) {
        onUnauthorized(
          'Your session expired. Please log in again to report ground status.'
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
          data?.error || `Could not submit report (status ${response.status}).`
        );
        setErrorDetails(Array.isArray(data?.details) ? data.details : []);
        return;
      }

      setCondition('');
      setCrowd('');
      setNote('');
      setSuccessMessage('Status report submitted. Thank you for helping local players.');
      onReportSubmitted?.(data);
    } catch {
      setErrorMessage(
        'Unable to reach the server. Please check that the backend is running and reachable.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-labelledby="report-status-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div>
        <h3
          id="report-status-heading"
          className="text-lg font-semibold text-slate-900"
        >
          Report live ground status
        </h3>
        <p className="mt-1 text-sm text-slate-600">
          Condition reports expire after 3 hours and crowd reports expire after
          45 minutes.
        </p>
        {!isLoggedIn && (
          <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
            Browsing as a guest. Login or register is required when submitting a
            report.
          </p>
        )}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
        >
          <p className="font-medium">{errorMessage}</p>
          {errorDetails.length > 0 && (
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-rose-700">
              {errorDetails.map((detail) => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-900"
        >
          {successMessage}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
        <fieldset disabled={submitting}>
          <legend className="text-sm font-medium text-slate-800">
            Condition <span className="text-rose-600">*</span>
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {CONDITION_OPTIONS.map((option) => {
              const isSelected = condition === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setCondition(option.value)}
                  className={`cursor-pointer rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 ${
                    isSelected
                      ? 'bg-emerald-800 text-white shadow-xs'
                      : 'border border-slate-300 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset disabled={submitting}>
          <legend className="text-sm font-medium text-slate-800">
            Crowd level <span className="text-rose-600">*</span>
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {CROWD_OPTIONS.map((option) => {
              const isSelected = crowd === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setCrowd(option.value)}
                  className={`cursor-pointer rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 ${
                    isSelected
                      ? 'bg-emerald-800 text-white shadow-xs'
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
              htmlFor="status-report-note"
              className="block text-sm font-medium text-slate-800"
            >
              Note <span className="text-xs text-slate-400">(optional)</span>
            </label>
            <span className="text-xs text-slate-500">
              {note.length} / {MAX_NOTE_LENGTH}
            </span>
          </div>
          <textarea
            id="status-report-note"
            rows={2}
            maxLength={MAX_NOTE_LENGTH}
            disabled={submitting}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="e.g., Damp near mid-wicket, dry outfield..."
            className="mt-1.5 w-full resize-y rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="cursor-pointer rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {submitting
            ? 'Submitting report...'
            : isLoggedIn
              ? 'Submit status report'
              : 'Login to report status'}
        </button>
      </form>
    </section>
  );
}
