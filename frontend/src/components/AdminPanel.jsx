import { useCallback, useEffect, useState } from 'react';
import { apiUrl } from '../utils/api.js';
import {
  ACCESS_BADGE_STYLES,
  formatLabel,
  formatTimestamp,
} from '../utils/statusFormat.js';

const STATUS_TABS = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
];

const ACCESS_OPTIONS = [
  { value: 'public', label: 'Public' },
  { value: 'college', label: 'College' },
  { value: 'permission-needed', label: 'Permission needed' },
  { value: 'restricted', label: 'Restricted' },
];

const MAX_REJECTION_REASON = 200;

export default function AdminPanel({
  token,
  onClose,
  onUnauthorized,
  onGroundReviewed,
}) {
  const [statusTab, setStatusTab] = useState('pending');
  const [summary, setSummary] = useState(null);
  const [grounds, setGrounds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [actionFeedback, setActionFeedback] = useState('');

  // Per-ground pending moderation UI state
  const [accessDrafts, setAccessDrafts] = useState({});
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [hidingId, setHidingId] = useState(null);
  const [hideReason, setHideReason] = useState('');
  const [reviewingId, setReviewingId] = useState(null);
  const [reviewErrors, setReviewErrors] = useState({});

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !reviewingId) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, reviewingId]);

  const loadAdminData = useCallback(
    async (tab, signal) => {
      setLoading(true);
      setErrorMessage('');

      try {
        const headers = {
          Authorization: `Bearer ${token}`,
        };
        const [summaryRes, groundsRes] = await Promise.all([
          fetch(apiUrl('/admin/summary'), {
            cache: 'no-store',
            headers,
            signal,
          }),
          fetch(apiUrl(`/admin/grounds?status=${tab}`), {
            cache: 'no-store',
            headers,
            signal,
          }),
        ]);

        if (summaryRes.status === 401 || groundsRes.status === 401) {
          onUnauthorized(
            'Your session expired. Please log in again to access admin moderation.'
          );
          return;
        }

        if (summaryRes.status === 403 || groundsRes.status === 403) {
          setErrorMessage('Admin access required.');
          setGrounds([]);
          return;
        }

        const summaryData = await summaryRes.json().catch(() => null);
        const groundsData = await groundsRes.json().catch(() => null);

        if (!summaryRes.ok) {
          throw new Error(
            summaryData?.error ||
              `Could not load admin summary (status ${summaryRes.status}).`
          );
        }
        if (!groundsRes.ok) {
          throw new Error(
            groundsData?.error ||
              `Could not load grounds queue (status ${groundsRes.status}).`
          );
        }

        if (signal?.aborted) {
          return;
        }

        setSummary(summaryData);
        const nextGrounds = Array.isArray(groundsData?.grounds)
          ? groundsData.grounds
          : [];
        setGrounds(nextGrounds);

        setAccessDrafts((prev) => {
          const updated = { ...prev };
          for (const g of nextGrounds) {
            if (!updated[g._id]) {
              updated[g._id] = g.accessType;
            }
          }
          return updated;
        });
      } catch (err) {
        if (err.name === 'AbortError') {
          return;
        }
        setErrorMessage(
          err.message ||
            'Unable to reach the server. Please check that the backend is reachable.'
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [token, onUnauthorized]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadAdminData(statusTab, controller.signal);
    return () => controller.abort();
  }, [statusTab, loadAdminData]);

  async function handleReview(ground, action) {
    setActionFeedback('');
    setReviewErrors((prev) => {
      const next = { ...prev };
      delete next[ground._id];
      return next;
    });

    const trimmedReason = rejectReason.trim();
    if (action === 'reject' && trimmedReason.length > MAX_REJECTION_REASON) {
      setReviewErrors((prev) => ({
        ...prev,
        [ground._id]: `Rejection reason must be at most ${MAX_REJECTION_REASON} characters.`,
      }));
      return;
    }

    const body =
      action === 'approve'
        ? {
            action: 'approve',
            accessType: accessDrafts[ground._id] || ground.accessType,
          }
        : {
            action: 'reject',
            rejectionReason: trimmedReason,
          };

    setReviewingId(ground._id);
    try {
      const response = await fetch(
        apiUrl(`/admin/grounds/${ground._id}/review`),
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(body),
        }
      );

      if (response.status === 401) {
        onUnauthorized(
          'Your session expired. Please log in again to review grounds.'
        );
        return;
      }

      if (response.status === 403) {
        setErrorMessage('Admin access required.');
        return;
      }

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setReviewErrors((prev) => ({
          ...prev,
          [ground._id]:
            data?.details?.join(' ') ||
            data?.error ||
            `Review failed (status ${response.status}).`,
        }));
        return;
      }

      // Immediately remove from Pending queue and update summary counts.
      setGrounds((prev) => prev.filter((item) => item._id !== ground._id));
      setSummary((prev) => {
        if (!prev) {
          return prev;
        }
        return {
          ...prev,
          pending: Math.max(0, prev.pending - 1),
          approved: action === 'approve' ? prev.approved + 1 : prev.approved,
          rejected: action === 'reject' ? prev.rejected + 1 : prev.rejected,
        };
      });

      setRejectingId(null);
      setRejectReason('');
      setActionFeedback(
        action === 'approve'
          ? `Approved "${ground.name}". It is now visible publicly.`
          : `Rejected "${ground.name}". It remains hidden from public listing.`
      );
      onGroundReviewed?.(action);
    } catch {
      setReviewErrors((prev) => ({
        ...prev,
        [ground._id]:
          'Unable to reach the server. Please check that the backend is reachable.',
      }));
    } finally {
      setReviewingId(null);
    }
  }

  async function handleHide(ground) {
    setActionFeedback('');
    setReviewErrors((prev) => {
      const next = { ...prev };
      delete next[ground._id];
      return next;
    });

    const trimmedReason = hideReason.trim();
    if (trimmedReason.length > MAX_REJECTION_REASON) {
      setReviewErrors((prev) => ({
        ...prev,
        [ground._id]: `Reason must be at most ${MAX_REJECTION_REASON} characters.`,
      }));
      return;
    }

    setReviewingId(ground._id);
    try {
      const response = await fetch(
        apiUrl(`/admin/grounds/${ground._id}/hide`),
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(
            trimmedReason ? { rejectionReason: trimmedReason } : {}
          ),
        }
      );

      if (response.status === 401) {
        onUnauthorized(
          'Your session expired. Please log in again to hide grounds.'
        );
        return;
      }

      if (response.status === 403) {
        setErrorMessage('Admin access required.');
        return;
      }

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setReviewErrors((prev) => ({
          ...prev,
          [ground._id]:
            data?.details?.join(' ') ||
            data?.error ||
            `Could not hide ground (status ${response.status}).`,
        }));
        return;
      }

      setGrounds((prev) => prev.filter((item) => item._id !== ground._id));
      setSummary((prev) => {
        if (!prev) {
          return prev;
        }
        return {
          ...prev,
          approved: Math.max(0, prev.approved - 1),
          rejected: prev.rejected + 1,
        };
      });
      setHidingId(null);
      setHideReason('');
      setActionFeedback(
        `Hidden "${ground.name}" from the public listing.`
      );
      onGroundReviewed?.('hide');
    } catch {
      setReviewErrors((prev) => ({
        ...prev,
        [ground._id]:
          'Unable to reach the server. Please check that the backend is reachable.',
      }));
    } finally {
      setReviewingId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-[1px] sm:p-5"
      onClick={(event) => {
        if (event.target === event.currentTarget && !reviewingId) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-panel-title"
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-emerald-900/15 bg-emerald-900 px-5 py-4 text-white sm:px-6">
          <div>
            <h2
              id="admin-panel-title"
              className="text-xl font-bold tracking-tight"
            >
              Admin moderation
            </h2>
            <p className="mt-0.5 text-xs text-emerald-100">
              Review pending ground submissions and check duplicate warnings.
              Rule/report deletion is API-only in this release.
            </p>
          </div>
          <button
            type="button"
            disabled={Boolean(reviewingId)}
            onClick={onClose}
            aria-label="Close admin panel"
            className="cursor-pointer rounded-lg p-1.5 text-emerald-100 transition-colors hover:bg-emerald-800 hover:text-white disabled:opacity-50"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {/* Summary counts */}
          {summary && (
            <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {[
                { label: 'Pending', value: summary.pending },
                { label: 'Approved', value: summary.approved },
                { label: 'Rejected', value: summary.rejected },
                { label: 'Rules', value: summary.totalRules },
                { label: 'Reports', value: summary.totalReports },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-center"
                >
                  <dt className="text-[11px] font-medium text-slate-500">
                    {stat.label}
                  </dt>
                  <dd className="mt-0.5 text-lg font-bold text-slate-900">
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {/* Status tabs */}
          <div
            role="tablist"
            aria-label="Moderation queue status"
            className="mt-5 grid grid-cols-3 rounded-xl bg-slate-100 p-1"
          >
            {STATUS_TABS.map((tab) => {
              const isSelected = statusTab === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => {
                    setStatusTab(tab.value);
                    setRejectingId(null);
                    setRejectReason('');
                    setHidingId(null);
                    setHideReason('');
                    setActionFeedback('');
                  }}
                  className={`cursor-pointer rounded-lg py-2 text-xs font-semibold transition-colors sm:text-sm ${
                    isSelected
                      ? 'bg-white text-emerald-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {actionFeedback && (
            <div
              role="status"
              className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-900"
            >
              {actionFeedback}
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800"
            >
              {errorMessage}
            </div>
          )}

          {loading ? (
            <div className="mt-5 space-y-3" aria-live="polite">
              <span className="sr-only">Loading moderation queue...</span>
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="h-28 animate-pulse rounded-xl border border-slate-200 bg-slate-50"
                />
              ))}
            </div>
          ) : grounds.length === 0 && !errorMessage ? (
            <p className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center text-sm text-slate-600">
              {statusTab === 'pending'
                ? 'No grounds waiting for review.'
                : `No ${statusTab} grounds found.`}
            </p>
          ) : (
            <ul className="mt-5 space-y-4">
              {grounds.map((ground) => {
                const coords = ground.location?.coordinates;
                const lat = Array.isArray(coords) ? coords[1] : null;
                const lng = Array.isArray(coords) ? coords[0] : null;
                const accessBadge = ACCESS_BADGE_STYLES[ground.accessType] ?? {
                  label: formatLabel(ground.accessType),
                  className: 'bg-slate-100 text-slate-700 ring-slate-200',
                };
                const isPending = ground.status === 'pending';
                const isReviewing = reviewingId === ground._id;
                const isRejectConfirmOpen = rejectingId === ground._id;
                const dup = ground.duplicateWarning;

                return (
                  <li
                    key={ground._id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${accessBadge.className}`}
                      >
                        {accessBadge.label}
                      </span>
                      {ground.isDemo && (
                        <span className="inline-flex items-center rounded-full bg-white px-2 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-300">
                          Demo
                        </span>
                      )}
                      <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-700">
                        {ground.status}
                      </span>
                    </div>

                    <h3 className="mt-2.5 text-base font-bold text-slate-900">
                      {ground.name}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {ground.area}, {ground.city || 'Chennai'} &middot;
                      Surface: {formatLabel(ground.surfaceType)} &middot; Pitch:{' '}
                      {formatLabel(ground.pitchType)}
                    </p>
                    <p className="mt-1 font-mono text-xs text-slate-500">
                      Coords:{' '}
                      {typeof lat === 'number' && typeof lng === 'number'
                        ? `${lat.toFixed(5)}, ${lng.toFixed(5)}`
                        : 'N/A'}
                    </p>

                    {ground.description && (
                      <p className="mt-2 text-sm text-slate-700">
                        {ground.description}
                      </p>
                    )}

                    <p className="mt-2 text-xs text-slate-500">
                      Submitted by{' '}
                      <span className="font-medium text-slate-700">
                        {ground.submittedBy?.name || 'Not recorded'}
                      </span>
                      {ground.createdAt
                        ? ` · ${formatTimestamp(ground.createdAt)}`
                        : ''}
                    </p>

                    {!isPending && (
                      <div className="mt-2 rounded-lg bg-white px-3 py-2 text-xs text-slate-600 ring-1 ring-inset ring-slate-200">
                        Reviewed by{' '}
                        <span className="font-medium text-slate-800">
                          {ground.reviewedBy?.name || 'Admin'}
                        </span>
                        {ground.reviewedAt
                          ? ` · ${formatTimestamp(ground.reviewedAt)}`
                          : ''}
                        {ground.status === 'rejected' &&
                          ground.rejectionReason && (
                            <p className="mt-1 text-rose-800">
                              Reason: {ground.rejectionReason}
                            </p>
                          )}
                      </div>
                    )}

                    {/* Approved tab: allow hiding non-demo grounds */}
                    {ground.status === 'approved' && (
                      <div className="mt-3 border-t border-slate-200 pt-3">
                        {ground.isDemo ? (
                          <span className="inline-flex items-center rounded-full bg-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700">
                            Demo ground
                          </span>
                        ) : (
                          <div className="space-y-2.5">
                            <button
                              type="button"
                              disabled={isReviewing}
                              onClick={() => {
                                setHidingId(
                                  hidingId === ground._id ? null : ground._id
                                );
                                setHideReason('');
                              }}
                              className="cursor-pointer rounded-xl border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              Hide from public
                            </button>

                            {hidingId === ground._id && (
                              <div className="space-y-2.5 rounded-xl border border-rose-200 bg-rose-50/70 p-3">
                                <p className="text-xs font-semibold text-rose-900">
                                  Hide this ground from public listing?
                                </p>
                                <input
                                  type="text"
                                  maxLength={MAX_REJECTION_REASON}
                                  disabled={isReviewing}
                                  value={hideReason}
                                  onChange={(event) =>
                                    setHideReason(event.target.value)
                                  }
                                  placeholder="Optional reason (defaults to Hidden by admin)"
                                  className="w-full rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-rose-500 focus:outline-none"
                                />
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    disabled={isReviewing}
                                    onClick={() => handleHide(ground)}
                                    className="cursor-pointer rounded-lg bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
                                  >
                                    {isReviewing ? 'Hiding...' : 'Confirm hide'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isReviewing}
                                    onClick={() => {
                                      setHidingId(null);
                                      setHideReason('');
                                    }}
                                    className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            )}

                            {reviewErrors[ground._id] && (
                              <p
                                role="alert"
                                className="text-xs font-medium text-rose-700"
                              >
                                {reviewErrors[ground._id]}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Duplicate warning */}
                    {dup?.possibleDuplicate && (
                      <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                        <p className="font-semibold">
                          Possible duplicate detected
                        </p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4">
                          {dup.nearby.map((item) => (
                            <li key={item.id}>
                              <span className="font-medium">{item.name}</span> (
                              {item.status}
                              {typeof item.distanceKm === 'number'
                                ? `, ${item.distanceKm.toFixed(2)} km away`
                                : ''}
                              )
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Pending-only review controls */}
                    {isPending && (
                      <div className="mt-4 space-y-3 border-t border-slate-200 pt-3">
                        <div className="flex flex-wrap items-end gap-3">
                          <div>
                            <label
                              htmlFor={`admin-access-${ground._id}`}
                              className="block text-xs font-medium text-slate-700"
                            >
                              Access type (correct if needed)
                            </label>
                            <select
                              id={`admin-access-${ground._id}`}
                              disabled={isReviewing}
                              value={
                                accessDrafts[ground._id] ?? ground.accessType
                              }
                              onChange={(event) =>
                                setAccessDrafts((prev) => ({
                                  ...prev,
                                  [ground._id]: event.target.value,
                                }))
                              }
                              className="mt-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                            >
                              {ACCESS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={isReviewing}
                              onClick={() => handleReview(ground, 'approve')}
                              className="cursor-pointer rounded-xl bg-emerald-800 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {isReviewing ? 'Saving...' : 'Approve'}
                            </button>
                            <button
                              type="button"
                              disabled={isReviewing}
                              onClick={() => {
                                setRejectingId(
                                  isRejectConfirmOpen ? null : ground._id
                                );
                                setRejectReason('');
                              }}
                              className="cursor-pointer rounded-xl border border-rose-300 bg-white px-4 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              Reject
                            </button>
                          </div>
                        </div>

                        {isRejectConfirmOpen && (
                          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 space-y-2.5">
                            <label
                              htmlFor={`reject-reason-${ground._id}`}
                              className="block text-xs font-medium text-rose-900"
                            >
                              Rejection reason (optional, max{' '}
                              {MAX_REJECTION_REASON} chars)
                            </label>
                            <input
                              id={`reject-reason-${ground._id}`}
                              type="text"
                              maxLength={MAX_REJECTION_REASON}
                              disabled={isReviewing}
                              value={rejectReason}
                              onChange={(event) =>
                                setRejectReason(event.target.value)
                              }
                              placeholder="e.g., Duplicate of existing approved ground"
                              className="w-full rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-rose-500 focus:outline-none"
                            />
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={isReviewing}
                                onClick={() => handleReview(ground, 'reject')}
                                className="cursor-pointer rounded-lg bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
                              >
                                {isReviewing
                                  ? 'Rejecting...'
                                  : 'Confirm reject'}
                              </button>
                              <button
                                type="button"
                                disabled={isReviewing}
                                onClick={() => {
                                  setRejectingId(null);
                                  setRejectReason('');
                                }}
                                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        {reviewErrors[ground._id] && (
                          <p
                            role="alert"
                            className="text-xs font-medium text-rose-700"
                          >
                            {reviewErrors[ground._id]}
                          </p>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
