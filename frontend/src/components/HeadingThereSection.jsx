import { useState } from 'react';
import { apiUrl } from '../utils/api.js';
import {
  ARRIVAL_OPTIONS,
  formatNextArrival,
  formatTimeOnly,
} from '../utils/statusFormat.js';

export default function HeadingThereSection({
  groundId,
  headingSummary,
  myHeadingIntent,
  token,
  isLoggedIn,
  onRequireLogin,
  onUnauthorized,
  onHeadingUpdated,
}) {
  const [selectedMinutes, setSelectedMinutes] = useState(30);
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [feedback, setFeedback] = useState('');

  const count = headingSummary?.count ?? 0;
  const nextArrivalAt = headingSummary?.nextArrivalAt ?? null;
  const isUserHeading = Boolean(isLoggedIn && myHeadingIntent?.isActive);
  const busy = submitting || cancelling;

  async function handleSubmit() {
    setErrorMessage('');
    setFeedback('');

    if (!isLoggedIn || !token) {
      onRequireLogin('Login or register is required to mark heading there.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(
        apiUrl(`/grounds/${groundId}/heading-intents`),
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ arrivalInMinutes: selectedMinutes }),
        }
      );

      if (response.status === 401) {
        onUnauthorized(
          'Your session expired. Please log in again to mark heading there.'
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
          data?.details?.join(' ') ||
            data?.error ||
            `Could not update heading-there intent (status ${response.status}).`
        );
        return;
      }

      setFeedback(
        isUserHeading
          ? `Arrival updated to ${selectedMinutes} min from now.`
          : `You're marked as heading there (${selectedMinutes} min).`
      );
      onHeadingUpdated?.(data.headingSummary, data.intent);
    } catch {
      setErrorMessage(
        'Unable to reach the server. Please check that the backend is running and reachable.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel() {
    setErrorMessage('');
    setFeedback('');

    if (!isLoggedIn || !token) {
      onRequireLogin('Login or register is required to cancel heading there.');
      return;
    }

    setCancelling(true);
    try {
      const response = await fetch(
        apiUrl(`/grounds/${groundId}/heading-intents/me`),
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.status === 401) {
        onUnauthorized(
          'Your session expired. Please log in again to manage heading there.'
        );
        return;
      }

      let data = null;
      try {
        data = await response.json();
      } catch {
        data = null;
      }

      if (response.status === 404) {
        // Sync UI cleanly if the intent already expired or was cancelled elsewhere.
        setFeedback('No active heading-there intent found.');
        onHeadingUpdated?.(data?.headingSummary ?? null, null, { refetch: true });
        return;
      }

      if (!response.ok) {
        setErrorMessage(
          data?.error ||
            `Could not cancel heading-there intent (status ${response.status}).`
        );
        return;
      }

      setFeedback('Heading-there intent cancelled.');
      onHeadingUpdated?.(data.headingSummary, null);
    } catch {
      setErrorMessage(
        'Unable to reach the server. Please check that the backend is running and reachable.'
      );
    } finally {
      setCancelling(false);
    }
  }

  return (
    <section
      aria-labelledby="heading-there-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3
            id="heading-there-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Heading there
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            <span className="font-semibold text-slate-900">
              {count} {count === 1 ? 'player' : 'players'} heading there
            </span>
            {count > 0 && nextArrivalAt && (
              <>
                {' '}
                &middot; Next arrival {formatNextArrival(nextArrivalAt)} (
                {formatTimeOnly(nextArrivalAt)})
              </>
            )}
          </p>
        </div>

        {isUserHeading && (
          <span className="inline-flex items-center rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
            You’re heading there
          </span>
        )}
      </div>

      {isUserHeading && myHeadingIntent?.expectedArrivalAt && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-sm text-emerald-950">
          <span>
            Expected arrival:{' '}
            <span className="font-semibold">
              {formatNextArrival(myHeadingIntent.expectedArrivalAt)}
            </span>{' '}
            ({formatTimeOnly(myHeadingIntent.expectedArrivalAt)})
            <span className="block text-xs text-emerald-800">
              Auto-expires 30 min after expected arrival.
            </span>
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={handleCancel}
            className="cursor-pointer rounded-full border border-rose-300 bg-white px-3.5 py-1 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {cancelling ? 'Cancelling...' : 'Cancel'}
          </button>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800"
        >
          {errorMessage}
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-900"
        >
          {feedback}
        </div>
      )}

      <div className="mt-4">
        <p className="text-xs font-medium text-slate-600">
          Arrival in (minutes from now)
        </p>
        <div
          role="group"
          aria-label="Choose arrival time in minutes"
          className="mt-2 flex flex-wrap gap-2"
        >
          {ARRIVAL_OPTIONS.map((minutes) => {
            const isSelected = selectedMinutes === minutes;
            return (
              <button
                key={minutes}
                type="button"
                disabled={busy}
                aria-pressed={isSelected}
                onClick={() => setSelectedMinutes(minutes)}
                className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm ${
                  isSelected
                    ? 'bg-emerald-800 text-white shadow-xs'
                    : 'border border-slate-300 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50'
                }`}
              >
                {minutes} min
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={handleSubmit}
          className="cursor-pointer rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {submitting
            ? isUserHeading
              ? 'Updating arrival...'
              : 'Saving...'
            : isUserHeading
              ? 'Update arrival'
              : "I'm heading there"}
        </button>

        {!isLoggedIn && (
          <span className="text-xs text-slate-500">
            Login required to mark heading there.
          </span>
        )}
      </div>

      <p className="mt-3 text-xs text-slate-500">
        Only the count and next arrival time are shown publicly.
      </p>
    </section>
  );
}
