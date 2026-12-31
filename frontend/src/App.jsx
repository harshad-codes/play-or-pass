import { useCallback, useEffect, useState } from 'react';
import AccessFilterChips from './components/AccessFilterChips.jsx';
import AddGroundPanel from './components/AddGroundPanel.jsx';
import AdminPanel from './components/AdminPanel.jsx';
import AuthHeader from './components/AuthHeader.jsx';
import AuthPanel from './components/AuthPanel.jsx';
import GroundCard from './components/GroundCard.jsx';
import GroundDetailView from './components/GroundDetailView.jsx';
import { apiUrl } from './utils/api.js';
import {
  clearStoredAuth,
  getStoredAuth,
  saveStoredAuth,
} from './utils/authStorage.js';

export default function App() {
  const [authToken, setAuthToken] = useState(() => getStoredAuth().token);
  const [currentUser, setCurrentUser] = useState(() => getStoredAuth().user);
  const [checkingAuth, setCheckingAuth] = useState(() =>
    Boolean(getStoredAuth().token)
  );
  const [authModalMode, setAuthModalMode] = useState(null);
  const [authNotice, setAuthNotice] = useState('');
  const [addGroundOpen, setAddGroundOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState('');
  const [selectedGroundId, setSelectedGroundId] = useState(null);

  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [accessType, setAccessType] = useState('');
  const [grounds, setGrounds] = useState([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const initialToken = getStoredAuth().token;
    if (!initialToken) {
      setCheckingAuth(false);
      return;
    }

    const controller = new AbortController();

    async function validateSession() {
      setCheckingAuth(true);
      try {
        const response = await fetch(apiUrl('/auth/me'), {
          headers: {
            Authorization: `Bearer ${initialToken}`,
          },
          signal: controller.signal,
        });

        if (getStoredAuth().token !== initialToken) {
          return;
        }

        if (response.status === 401) {
          clearStoredAuth();
          setAuthToken(null);
          setCurrentUser(null);
          return;
        }

        if (!response.ok) {
          return;
        }

        const data = await response.json();
        if (data?.user && getStoredAuth().token === initialToken) {
          const safeUser = saveStoredAuth(initialToken, data.user);
          setAuthToken(initialToken);
          setCurrentUser(safeUser);
        }
      } catch (err) {
        if (err.name === 'AbortError') {
          return;
        }
      } finally {
        if (!controller.signal.aborted) {
          setCheckingAuth(false);
        }
      }
    }

    validateSession();

    return () => controller.abort();
  }, []);

  function handleAuthSuccess(token, user) {
    const safeUser = saveStoredAuth(token, user);
    setAuthToken(token);
    setCurrentUser(safeUser);
    setAuthModalMode(null);
    setAuthNotice('');
  }

  function handleLogout() {
    clearStoredAuth();
    setAuthToken(null);
    setCurrentUser(null);
    setAddGroundOpen(false);
    setAdminOpen(false);
  }

  function handleAddGroundClick() {
    setSubmitSuccess('');
    if (authToken && currentUser) {
      setAddGroundOpen(true);
    } else {
      setAuthNotice('Login or register is required to add a ground.');
      setAuthModalMode('login');
    }
  }

  function handleAddGroundSuccess() {
    setAddGroundOpen(false);
    setSubmitSuccess(
      'Ground submitted and pending admin approval. It will not appear in the public listing until approved.'
    );
  }

  function handleAddGroundUnauthorized() {
    clearStoredAuth();
    setAuthToken(null);
    setCurrentUser(null);
    setAddGroundOpen(false);
    setAuthNotice('Your session expired. Please log in again to add a ground.');
    setAuthModalMode('login');
  }

  const handleRequireLogin = useCallback((noticeMessage) => {
    setAuthNotice(noticeMessage || 'Login or register is required.');
    setAuthModalMode('login');
  }, []);

  const handleAuthExpired = useCallback((noticeMessage) => {
    clearStoredAuth();
    setAuthToken(null);
    setCurrentUser(null);
    setAddGroundOpen(false);
    setAdminOpen(false);
    setAuthNotice(
      noticeMessage || 'Your session expired. Please log in again.'
    );
    setAuthModalMode('login');
  }, []);

  const handleGroundSummaryUpdated = useCallback((groundId, patch) => {
    if (!patch || typeof patch !== 'object') {
      return;
    }
    setGrounds((prev) =>
      prev.map((ground) =>
        ground._id === groundId ? { ...ground, ...patch } : ground
      )
    );
  }, []);

  function handleSelectGround(ground) {
    if (!ground?._id) {
      return;
    }
    setSelectedGroundId(ground._id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput.trim());
    }, 250);

    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();

    async function fetchGrounds() {
      setLoading(true);
      setError('');

      try {
        const params = new URLSearchParams();
        if (searchQuery) {
          params.set('search', searchQuery);
        }
        if (accessType) {
          params.set('accessType', accessType);
        }

        const queryString = params.toString();
        const url = queryString
          ? apiUrl(`/grounds?${queryString}`)
          : apiUrl('/grounds');

        const response = await fetch(url, { signal: controller.signal });
        let data = null;

        try {
          data = await response.json();
        } catch {
          data = null;
        }

        if (!response.ok) {
          const message =
            data?.error ||
            `Could not load grounds (status ${response.status}).`;
          throw new Error(message);
        }

        const nextGrounds = Array.isArray(data?.grounds) ? data.grounds : [];
        const nextCount =
          typeof data?.count === 'number' ? data.count : nextGrounds.length;

        setGrounds(nextGrounds);
        setCount(nextCount);
      } catch (err) {
        if (err.name === 'AbortError') {
          return;
        }
        setGrounds([]);
        setCount(0);
        setError(err.message || 'Unable to reach the server.');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchGrounds();

    return () => controller.abort();
  }, [searchQuery, accessType, reloadKey]);

  const hasActiveFilters = Boolean(searchQuery || accessType);

  function handleClearFilters() {
    setSearchInput('');
    setSearchQuery('');
    setAccessType('');
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-emerald-900/15 bg-emerald-900 text-white">
        <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-emerald-100 ring-1 ring-inset ring-emerald-500/40"
                aria-hidden="true"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-5 w-5"
                >
                  <circle cx="12" cy="12" r="8" />
                  <path d="M12 4v16" />
                  <path d="M8.5 8.5c1.5 1.5 1.5 5.5 0 7" />
                  <path d="M15.5 8.5c-1.5 1.5-1.5 5.5 0 7" />
                </svg>
              </span>
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                PlayOrPass
              </h1>
            </div>

            <AuthHeader
              user={authToken ? currentUser : null}
              checkingAuth={checkingAuth}
              onOpenLogin={() => {
                setAuthNotice('');
                setAuthModalMode('login');
              }}
              onOpenRegister={() => {
                setAuthNotice('');
                setAuthModalMode('register');
              }}
              onOpenAdmin={() => setAdminOpen(true)}
              onLogout={handleLogout}
            />
          </div>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-emerald-100 sm:text-base">
            Find a local ground. Check if it’s playable and free. Know the
            boundary and local rules before you travel.
          </p>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {selectedGroundId ? (
          <GroundDetailView
            key={selectedGroundId}
            groundId={selectedGroundId}
            token={authToken}
            isLoggedIn={Boolean(authToken && currentUser)}
            onBack={() => setSelectedGroundId(null)}
            onSelectGround={(nextId) => {
              setSelectedGroundId(nextId);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onRequireLogin={handleRequireLogin}
            onUnauthorized={handleAuthExpired}
            onGroundSummaryUpdated={handleGroundSummaryUpdated}
          />
        ) : (
          <>
            {submitSuccess && (
          <div
            role="status"
            className="mb-5 flex items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          >
            <p className="font-medium">{submitSuccess}</p>
            <button
              type="button"
              onClick={() => setSubmitSuccess('')}
              aria-label="Dismiss notification"
              className="cursor-pointer rounded-md p-1 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-900"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>
        )}

        <section
          aria-label="Search and filter grounds"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <label htmlFor="ground-search" className="sr-only">
                Search grounds by name, area, or description
              </label>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.85"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                id="ground-search"
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search by ground name or area (e.g., Adyar, Guindy)..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pr-10 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setSearchQuery('');
                  }}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    className="h-4 w-4"
                    aria-hidden="true"
                  >
                    <path d="M18 6 6 18" />
                    <path d="m6 6 12 12" />
                  </svg>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleAddGroundClick}
              className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path d="M12 5v14" />
                <path d="M5 12h14" />
              </svg>
              Add ground
            </button>
          </div>

          <div className="mt-4">
            <AccessFilterChips value={accessType} onChange={setAccessType} />
          </div>
        </section>

        <section aria-label="Grounds listing" className="mt-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-slate-600" aria-live="polite">
              {loading
                ? 'Loading grounds...'
                : error
                  ? 'Unable to load grounds'
                  : `${count} ${count === 1 ? 'ground' : 'grounds'} found`}
            </p>
            {hasActiveFilters && !loading && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="cursor-pointer text-sm font-medium text-emerald-700 hover:text-emerald-900 hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>

          {loading && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
                  aria-hidden="true"
                >
                  <div className="flex gap-2">
                    <div className="h-5 w-16 rounded-full bg-slate-200" />
                    <div className="h-5 w-12 rounded-full bg-slate-100" />
                  </div>
                  <div className="mt-4 h-6 w-3/4 rounded-md bg-slate-200" />
                  <div className="mt-2 h-4 w-1/2 rounded-md bg-slate-100" />
                  <div className="mt-4 h-14 rounded-xl bg-slate-100" />
                  <div className="mt-4 h-4 w-full rounded-md bg-slate-100" />
                  <div className="mt-2 h-4 w-5/6 rounded-md bg-slate-100" />
                  <div className="mt-4 h-9 rounded-lg bg-slate-100" />
                </div>
              ))}
            </div>
          )}

          {!loading && error && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center"
            >
              <h2 className="text-base font-semibold text-rose-900">
                Could not load grounds
              </h2>
              <p className="mt-1.5 text-sm text-rose-800">{error}</p>
              <p className="mt-1 text-sm text-rose-700">
                Please check that the PlayOrPass backend server is running and
                connected to MongoDB.
              </p>
              <button
                type="button"
                onClick={() => setReloadKey((key) => key + 1)}
                className="mt-4 cursor-pointer rounded-full bg-rose-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-rose-800"
              >
                Try again
              </button>
            </div>
          )}

          {!loading && !error && grounds.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <h2 className="text-base font-semibold text-slate-900">
                No grounds found
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                {hasActiveFilters
                  ? 'No approved grounds match your current search or access filter.'
                  : 'No approved grounds are available yet.'}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="mt-4 cursor-pointer rounded-full bg-emerald-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-800"
                >
                  Clear filters
                </button>
              )}
            </div>
          )}

          {!loading && !error && grounds.length > 0 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {grounds.map((ground) => (
                <GroundCard
                  key={ground._id || `${ground.name}-${ground.area}`}
                  ground={ground}
                  onSelect={handleSelectGround}
                />
              ))}
            </div>
          )}
        </section>
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-5xl px-4 py-5 text-xs text-slate-500 sm:px-6">
          PlayOrPass &middot; Condition reports expire after 3 hours; crowd
          reports expire after 45 minutes; heading-there intents expire 30
          minutes after expected arrival.
        </div>
      </footer>

      {authModalMode && (
        <AuthPanel
          mode={authModalMode}
          notice={authNotice}
          onModeChange={setAuthModalMode}
          onClose={() => {
            setAuthModalMode(null);
            setAuthNotice('');
          }}
          onAuthSuccess={handleAuthSuccess}
        />
      )}

      {addGroundOpen && (
        <AddGroundPanel
          token={authToken}
          onClose={() => setAddGroundOpen(false)}
          onSuccess={handleAddGroundSuccess}
          onUnauthorized={handleAddGroundUnauthorized}
        />
      )}

      {adminOpen && authToken && currentUser?.role === 'admin' && (
        <AdminPanel
          token={authToken}
          onClose={() => setAdminOpen(false)}
          onUnauthorized={handleAuthExpired}
          onGroundReviewed={() => setReloadKey((key) => key + 1)}
        />
      )}
    </div>
  );
}
