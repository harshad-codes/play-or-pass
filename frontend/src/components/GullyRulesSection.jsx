import { useState } from 'react';
import { apiUrl } from '../utils/api.js';
import { formatRelativeAgeFromIso } from '../utils/statusFormat.js';

const CATEGORY_OPTIONS = [
  { value: 'boundary', label: 'Boundary' },
  { value: 'dismissal', label: 'Dismissal' },
  { value: 'bowling', label: 'Bowling' },
  { value: 'batting', label: 'Batting' },
  { value: 'fielding', label: 'Fielding' },
  { value: 'equipment', label: 'Equipment' },
  { value: 'other', label: 'Other' },
];

const TAG_OPTIONS = [
  { value: '', label: 'None (optional)' },
  { value: 'tree-is-four', label: 'Tree is four' },
  { value: 'wall-is-six', label: 'Wall is six' },
  { value: 'road-is-out', label: 'Road is out' },
  { value: 'one-bounce-out', label: 'One-bounce out' },
  { value: 'last-man-stands', label: 'Last man stands' },
  { value: 'common-player', label: 'Common player' },
  { value: 'no-lb', label: 'No LBW' },
  { value: 'wide-rules', label: 'Wide rules' },
  { value: 'other', label: 'Other' },
];

const CATEGORY_LABELS = Object.fromEntries(
  CATEGORY_OPTIONS.map((item) => [item.value, item.label])
);

const TAG_LABELS = Object.fromEntries(
  TAG_OPTIONS.filter((item) => item.value).map((item) => [
    item.value,
    item.label,
  ])
);

const MAX_RULE_TEXT_LENGTH = 160;

export default function GullyRulesSection({
  groundId,
  rules = [],
  token,
  isLoggedIn,
  onRequireLogin,
  onUnauthorized,
  onRuleCreated,
  onRuleUpdated,
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [category, setCategory] = useState('boundary');
  const [tag, setTag] = useState('');
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [errorDetails, setErrorDetails] = useState([]);
  const [feedback, setFeedback] = useState('');
  const [votingRuleId, setVotingRuleId] = useState(null);
  const [voteErrors, setVoteErrors] = useState({});

  function handleToggleForm() {
    setFeedback('');
    setErrorMessage('');
    setErrorDetails([]);

    if (!formOpen && (!isLoggedIn || !token)) {
      onRequireLogin('Login or register is required to add a local rule.');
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
      onRequireLogin('Login or register is required to add a local rule.');
      return;
    }

    const trimmedText = text.trim();
    const details = [];
    if (!trimmedText) {
      details.push('Rule text is required.');
    } else if (trimmedText.length > MAX_RULE_TEXT_LENGTH) {
      details.push(`Rule text must be at most ${MAX_RULE_TEXT_LENGTH} characters.`);
    }

    if (details.length > 0) {
      setErrorMessage('Please fix the fields below before saving.');
      setErrorDetails(details);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(apiUrl(`/grounds/${groundId}/rules`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          category,
          tag: tag || undefined,
          text: trimmedText,
        }),
      });

      if (response.status === 401) {
        onUnauthorized(
          'Your session expired. Please log in again to add a local rule.'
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
          data?.error || `Could not save rule (status ${response.status}).`
        );
        setErrorDetails(Array.isArray(data?.details) ? data.details : []);
        return;
      }

      setCategory('boundary');
      setTag('');
      setText('');
      setFormOpen(false);
      setFeedback('Local rule added.');
      onRuleCreated?.(data.rule);
    } catch {
      setErrorMessage(
        'Unable to reach the server. Please check that the backend is running and reachable.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVote(ruleId, type) {
    setFeedback('');
    setVoteErrors((prev) => {
      const next = { ...prev };
      delete next[ruleId];
      return next;
    });

    if (!isLoggedIn || !token) {
      onRequireLogin(
        'Login or register is required to confirm or dispute a local rule.'
      );
      return;
    }

    setVotingRuleId(ruleId);
    try {
      const response = await fetch(apiUrl(`/rules/${ruleId}/votes`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ type }),
      });

      if (response.status === 401) {
        onUnauthorized(
          'Your session expired. Please log in again to vote on local rules.'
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
          [ruleId]:
            data?.error || `Could not save your vote (status ${response.status}).`,
        }));
        return;
      }

      setFeedback(type === 'confirm' ? 'Rule confirmed.' : 'Rule disputed.');
      onRuleUpdated?.(data.rule);
    } catch {
      setVoteErrors((prev) => ({
        ...prev,
        [ruleId]:
          'Unable to reach the server. Please check that the backend is running and reachable.',
      }));
    } finally {
      setVotingRuleId(null);
    }
  }

  return (
    <section
      aria-labelledby="gully-rules-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3
            id="gully-rules-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Gully rules
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Local house rules shared and confirmed by players.
          </p>
        </div>

        <button
          type="button"
          onClick={handleToggleForm}
          className="cursor-pointer rounded-full border border-emerald-300 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100"
        >
          {formOpen ? 'Close form' : 'Add rule'}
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
            Add a local rule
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

          <fieldset disabled={submitting}>
            <legend className="text-xs font-medium text-slate-700">
              Category <span className="text-rose-600">*</span>
            </legend>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {CATEGORY_OPTIONS.map((option) => {
                const isSelected = category === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setCategory(option.value)}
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
            <label
              htmlFor="rule-tag"
              className="block text-xs font-medium text-slate-700"
            >
              Quick tag <span className="text-slate-400">(optional)</span>
            </label>
            <select
              id="rule-tag"
              disabled={submitting}
              value={tag}
              onChange={(event) => setTag(event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60"
            >
              {TAG_OPTIONS.map((option) => (
                <option key={option.value || 'none'} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="rule-text"
                className="text-xs font-medium text-slate-700"
              >
                Rule <span className="text-rose-600">*</span>
              </label>
              <span className="text-[11px] text-slate-500">
                {text.length} / {MAX_RULE_TEXT_LENGTH}
              </span>
            </div>
            <textarea
              id="rule-text"
              rows={2}
              maxLength={MAX_RULE_TEXT_LENGTH}
              disabled={submitting}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="e.g., Direct hit on the banyan tree on leg side is four."
              className="mt-1 w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="cursor-pointer rounded-xl bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {submitting ? 'Saving rule...' : 'Save rule'}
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

      {rules.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">
          No local rules added yet.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {rules.map((rule) => {
            const isVoting = votingRuleId === rule._id;
            const voteError = voteErrors[rule._id];

            return (
              <li
                key={rule._id}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-300">
                    {CATEGORY_LABELS[rule.category] ?? rule.category}
                  </span>
                  {rule.tag && (
                    <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 ring-1 ring-inset ring-emerald-200">
                      {TAG_LABELS[rule.tag] ?? rule.tag}
                    </span>
                  )}
                </div>

                <p className="mt-2.5 text-sm leading-relaxed text-slate-900">
                  {rule.text}
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    Added by{' '}
                    <span className="font-medium text-slate-700">
                      {rule.createdBy?.name || 'Local player'}
                    </span>
                    {rule.createdAt
                      ? ` · ${formatRelativeAgeFromIso(rule.createdAt)}`
                      : ''}
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isVoting}
                      onClick={() => handleVote(rule._id, 'confirm')}
                      className="cursor-pointer rounded-full border border-emerald-200 bg-emerald-50/70 px-3 py-1 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Confirm ({rule.confirmations ?? 0})
                    </button>
                    <button
                      type="button"
                      disabled={isVoting}
                      onClick={() => handleVote(rule._id, 'dispute')}
                      className="cursor-pointer rounded-full border border-rose-200 bg-rose-50/70 px-3 py-1 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Dispute ({rule.disputes ?? 0})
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
  );
}
