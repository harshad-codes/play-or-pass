import { useEffect, useState } from 'react';
import { apiUrl } from '../utils/api.js';

const ACCESS_OPTIONS = [
  { label: 'Select access type', value: '' },
  { label: 'Public', value: 'public' },
  { label: 'College', value: 'college' },
  { label: 'Permission needed', value: 'permission-needed' },
  { label: 'Restricted', value: 'restricted' },
];

const SURFACE_OPTIONS = [
  { label: 'Unknown', value: 'unknown' },
  { label: 'Mud', value: 'mud' },
  { label: 'Grass', value: 'grass' },
  { label: 'Concrete', value: 'concrete' },
  { label: 'Turf', value: 'turf' },
  { label: 'Mixed', value: 'mixed' },
];

const PITCH_OPTIONS = [
  { label: 'Unknown', value: 'unknown' },
  { label: 'Concrete', value: 'concrete' },
  { label: 'Mat', value: 'mat' },
  { label: 'Mud', value: 'mud' },
  { label: 'Turf', value: 'turf' },
  { label: 'None', value: 'none' },
];

function isValidHttpUrl(value) {
  if (!/^https?:\/\//i.test(value)) {
    return false;
  }

  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export default function AddGroundPanel({
  token,
  onClose,
  onSuccess,
  onUnauthorized,
}) {
  const [name, setName] = useState('');
  const [area, setArea] = useState('');
  const [city, setCity] = useState('Chennai');
  const [accessType, setAccessType] = useState('');
  const [surfaceType, setSurfaceType] = useState('unknown');
  const [pitchType, setPitchType] = useState('unknown');
  const [description, setDescription] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');

  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [errorDetails, setErrorDetails] = useState([]);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, submitting]);

  function handleUseCurrentLocation() {
    setLocationError('');

    if (!navigator.geolocation) {
      setLocationError(
        'Geolocation is not supported by your browser. Please enter latitude and longitude manually.'
      );
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude.toFixed(6));
        setLongitude(position.coords.longitude.toFixed(6));
        setLocating(false);
      },
      (geoError) => {
        setLocating(false);
        if (geoError.code === 1) {
          setLocationError(
            'Location permission was denied. Please allow location access or enter coordinates manually.'
          );
        } else if (geoError.code === 2) {
          setLocationError(
            'Your current location is unavailable. Please enter coordinates manually.'
          );
        } else if (geoError.code === 3) {
          setLocationError(
            'Location request timed out. Please try again or enter coordinates manually.'
          );
        } else {
          setLocationError(
            'Unable to get your current location. Please enter coordinates manually.'
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  }

  function validateForm() {
    const details = [];

    if (!name.trim()) {
      details.push('Ground name is required.');
    }

    if (!area.trim()) {
      details.push('Area is required.');
    }

    if (!accessType) {
      details.push('Access type is required.');
    }

    const latRaw = latitude.trim();
    const lngRaw = longitude.trim();
    const parsedLat = Number(latRaw);
    const parsedLng = Number(lngRaw);

    if (!latRaw || !Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90) {
      details.push('Latitude is required and must be a number between -90 and 90.');
    }

    if (
      !lngRaw ||
      !Number.isFinite(parsedLng) ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      details.push(
        'Longitude is required and must be a number between -180 and 180.'
      );
    }

    const trimmedPhoto = photoUrl.trim();
    if (trimmedPhoto && !isValidHttpUrl(trimmedPhoto)) {
      details.push('Photo URL must start with http:// or https://.');
    }

    return {
      details,
      parsedLat,
      parsedLng,
      trimmedPhoto,
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage('');
    setErrorDetails([]);

    const { details, parsedLat, parsedLng, trimmedPhoto } = validateForm();
    if (details.length > 0) {
      setErrorMessage('Please fix the fields below before submitting.');
      setErrorDetails(details);
      return;
    }

    if (!token) {
      onUnauthorized();
      return;
    }

    setSubmitting(true);

    const payload = {
      name: name.trim(),
      area: area.trim(),
      city: city.trim() || 'Chennai',
      accessType,
      surfaceType,
      pitchType,
      description: description.trim(),
      location: {
        type: 'Point',
        coordinates: [parsedLng, parsedLat],
      },
      photos: trimmedPhoto ? [trimmedPhoto] : [],
    };

    try {
      const response = await fetch(apiUrl('/grounds'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (response.status === 401) {
        onUnauthorized();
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
          data?.error || `Could not submit ground (status ${response.status}).`
        );
        setErrorDetails(Array.isArray(data?.details) ? data.details : []);
        return;
      }

      onSuccess();
    } catch {
      setErrorMessage(
        'Unable to reach the server. Please check that the backend is running and reachable.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-ground-dialog-title"
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="add-ground-dialog-title"
              className="text-xl font-bold tracking-tight text-slate-900"
            >
              Add a ground
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              New submissions are saved as pending and reviewed by an admin
              before appearing publicly.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close add ground dialog"
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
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

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
          >
            <p className="font-medium">{errorMessage}</p>
            {errorDetails.length > 0 && (
              <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-xs text-rose-700">
                {errorDetails.map((detail) => (
                  <li key={detail}>{detail}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="ground-name"
              className="block text-sm font-medium text-slate-700"
            >
              Ground name <span className="text-rose-600">*</span>
            </label>
            <input
              id="ground-name"
              type="text"
              required
              disabled={submitting}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g., Besant Nagar Open Patch"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="ground-area"
                className="block text-sm font-medium text-slate-700"
              >
                Area <span className="text-rose-600">*</span>
              </label>
              <input
                id="ground-area"
                type="text"
                required
                disabled={submitting}
                value={area}
                onChange={(event) => setArea(event.target.value)}
                placeholder="e.g., Adyar"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60"
              />
            </div>

            <div>
              <label
                htmlFor="ground-city"
                className="block text-sm font-medium text-slate-700"
              >
                City
              </label>
              <input
                id="ground-city"
                type="text"
                disabled={submitting}
                value={city}
                onChange={(event) => setCity(event.target.value)}
                placeholder="Chennai"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="ground-access-type"
              className="block text-sm font-medium text-slate-700"
            >
              Access type <span className="text-rose-600">*</span>
            </label>
            <select
              id="ground-access-type"
              required
              disabled={submitting}
              value={accessType}
              onChange={(event) => setAccessType(event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60"
            >
              {ACCESS_OPTIONS.map((option) => (
                <option key={option.value || 'empty'} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="ground-surface-type"
                className="block text-sm font-medium text-slate-700"
              >
                Surface type
              </label>
              <select
                id="ground-surface-type"
                disabled={submitting}
                value={surfaceType}
                onChange={(event) => setSurfaceType(event.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60"
              >
                {SURFACE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="ground-pitch-type"
                className="block text-sm font-medium text-slate-700"
              >
                Pitch type
              </label>
              <select
                id="ground-pitch-type"
                disabled={submitting}
                value={pitchType}
                onChange={(event) => setPitchType(event.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60"
              >
                {PITCH_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <fieldset className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <legend className="text-sm font-medium text-slate-800">
                Location coordinates <span className="text-rose-600">*</span>
              </legend>
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                disabled={locating || submitting}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-emerald-300 bg-white px-3 py-1 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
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
                {locating ? 'Getting location...' : 'Use my current location'}
              </button>
            </div>

            {locationError && (
              <p
                role="alert"
                className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
              >
                {locationError}
              </p>
            )}

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="ground-latitude"
                  className="block text-xs font-medium text-slate-600"
                >
                  Latitude (-90 to 90)
                </label>
                <input
                  id="ground-latitude"
                  type="number"
                  step="any"
                  min="-90"
                  max="90"
                  required
                  disabled={submitting}
                  value={latitude}
                  onChange={(event) => setLatitude(event.target.value)}
                  placeholder="e.g., 13.0067"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="ground-longitude"
                  className="block text-xs font-medium text-slate-600"
                >
                  Longitude (-180 to 180)
                </label>
                <input
                  id="ground-longitude"
                  type="number"
                  step="any"
                  min="-180"
                  max="180"
                  required
                  disabled={submitting}
                  value={longitude}
                  onChange={(event) => setLongitude(event.target.value)}
                  placeholder="e.g., 80.2565"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60"
                />
              </div>
            </div>
          </fieldset>

          <div>
            <label
              htmlFor="ground-description"
              className="block text-sm font-medium text-slate-700"
            >
              Description <span className="text-xs text-slate-400">(optional)</span>
            </label>
            <textarea
              id="ground-description"
              rows={3}
              disabled={submitting}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Helpful details about entry gate, terrain, or shade..."
              className="mt-1 w-full resize-y rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60"
            />
          </div>

          <div>
            <label
              htmlFor="ground-photo-url"
              className="block text-sm font-medium text-slate-700"
            >
              Photo URL <span className="text-xs text-slate-400">(optional)</span>
            </label>
            <input
              id="ground-photo-url"
              type="url"
              disabled={submitting}
              value={photoUrl}
              onChange={(event) => setPhotoUrl(event.target.value)}
              placeholder="https://example.com/ground.jpg"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60"
            />
            <p className="mt-1 text-xs text-slate-500">
              If provided, must start with http:// or https://.
            </p>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="cursor-pointer rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {submitting ? 'Submitting ground...' : 'Submit ground'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
