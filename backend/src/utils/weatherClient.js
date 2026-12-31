export const WEATHER_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
export const WEATHER_TIMEOUT_MS = 8000; // 8 seconds
export const WEATHER_MAX_ATTEMPTS = 2; // initial attempt + 1 retry
export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000; // Asia/Kolkata (UTC+05:30)

export const WEATHER_REQUEST_HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'PlayOrPass/1.0',
};

const weatherCache = new Map();

/**
 * Extracts { lat, lng } from a GeoJSON Point { type: 'Point', coordinates: [lng, lat] }.
 */
export function extractLatLngFromLocation(location) {
  const coords = location?.coordinates;
  if (
    !Array.isArray(coords) ||
    coords.length !== 2 ||
    !Number.isFinite(coords[0]) ||
    !Number.isFinite(coords[1])
  ) {
    return null;
  }

  const lng = coords[0];
  const lat = coords[1];

  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return null;
  }

  return { lat, lng };
}

export function getWeatherCacheKey(lat, lng) {
  return `${Number(lat).toFixed(2)},${Number(lng).toFixed(2)}`;
}

export function clearWeatherCache() {
  weatherCache.clear();
}

export function buildOpenMeteoUrl(lat, lng) {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lng),
    current: 'temperature_2m,precipitation,weather_code',
    hourly: 'precipitation,precipitation_probability',
    past_days: '2',
    forecast_days: '2',
    timezone: 'Asia/Kolkata',
  });
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
}

function parseIstHourTimestamp(timeString) {
  if (typeof timeString !== 'string' || !timeString.trim()) {
    return NaN;
  }
  const trimmed = timeString.trim();
  // Open-Meteo returns local timestamps without an offset when timezone=Asia/Kolkata.
  if (/[zZ]|[+-]\d{2}:\d{2}$/.test(trimmed)) {
    return new Date(trimmed).getTime();
  }
  const withSeconds = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)
    ? `${trimmed}:00`
    : trimmed;
  return new Date(`${withSeconds}+05:30`).getTime();
}

function roundOneDecimal(value) {
  return Math.round(value * 10) / 10;
}

export function parseOpenMeteoForecast(payload, now = new Date()) {
  if (!payload || typeof payload !== 'object') {
    return null;
  }

  const nowMs = new Date(now).getTime();
  const h24AgoMs = nowMs - 24 * 60 * 60 * 1000;
  const h48AgoMs = nowMs - 48 * 60 * 60 * 1000;
  const h6AheadMs = nowMs + 6 * 60 * 60 * 1000;

  const rawTemp = payload.current?.temperature_2m;
  const currentTempC =
    typeof rawTemp === 'number' && Number.isFinite(rawTemp)
      ? roundOneDecimal(rawTemp)
      : null;

  const rawCurrentPrecip = payload.current?.precipitation;
  const rainingNow =
    typeof rawCurrentPrecip === 'number' && Number.isFinite(rawCurrentPrecip)
      ? rawCurrentPrecip > 0
      : false;

  const times = Array.isArray(payload.hourly?.time) ? payload.hourly.time : [];
  const precips = Array.isArray(payload.hourly?.precipitation)
    ? payload.hourly.precipitation
    : [];
  const probs = Array.isArray(payload.hourly?.precipitation_probability)
    ? payload.hourly.precipitation_probability
    : [];

  let rainLast24h = 0;
  let rainLast48h = 0;
  let rainNext6h = 0;
  let maxProbNext6h = 0;
  let foundProbNext6h = false;

  for (let i = 0; i < times.length; i += 1) {
    const tMs = parseIstHourTimestamp(times[i]);
    if (!Number.isFinite(tMs)) {
      continue;
    }

    const precip =
      typeof precips[i] === 'number' && Number.isFinite(precips[i])
        ? Math.max(0, precips[i])
        : 0;
    const prob =
      typeof probs[i] === 'number' && Number.isFinite(probs[i])
        ? Math.max(0, Math.min(100, probs[i]))
        : null;

    if (tMs >= h24AgoMs && tMs <= nowMs) {
      rainLast24h += precip;
    }
    if (tMs >= h48AgoMs && tMs <= nowMs) {
      rainLast48h += precip;
    }
    if (tMs > nowMs && tMs <= h6AheadMs) {
      rainNext6h += precip;
      if (prob !== null) {
        foundProbNext6h = true;
        if (prob > maxProbNext6h) {
          maxProbNext6h = prob;
        }
      }
    }
  }

  return {
    currentTempC,
    rainingNow,
    rainLast24hMm: roundOneDecimal(rainLast24h),
    rainLast48hMm: roundOneDecimal(rainLast48h),
    rainNext6hMm: roundOneDecimal(rainNext6h),
    maxRainProbabilityNext6h: foundProbNext6h ? Math.round(maxProbNext6h) : null,
    source: 'Open-Meteo',
    fetchedAt: new Date(nowMs).toISOString(),
  };
}

export async function fetchWeatherForCoords(
  lat,
  lng,
  {
    fetchImpl = fetch,
    now = new Date(),
    ttlMs = WEATHER_CACHE_TTL_MS,
    timeoutMs = WEATHER_TIMEOUT_MS,
    maxAttempts = WEATHER_MAX_ATTEMPTS,
  } = {}
) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  const nowMs = new Date(now).getTime();
  const key = getWeatherCacheKey(lat, lng);
  const cached = weatherCache.get(key);

  if (cached && nowMs - cached.cachedAtMs < ttlMs) {
    return cached.data;
  }

  const url = buildOpenMeteoUrl(lat, lng);

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetchImpl(url, {
        headers: WEATHER_REQUEST_HEADERS,
        signal: controller.signal,
      });

      if (!response.ok) {
        console.warn(
          `[weather] Open-Meteo HTTP ${response.status} (attempt ${attempt}/${maxAttempts}, coords ${key})`
        );
        // Retry once only on transient 5xx/429 responses.
        const isRetryableStatus =
          response.status >= 500 || response.status === 429;
        if (isRetryableStatus && attempt < maxAttempts) {
          continue;
        }
        return null;
      }

      const payload = await response.json();
      const parsed = parseOpenMeteoForecast(payload, new Date(nowMs));
      if (!parsed) {
        console.warn(
          `[weather] Open-Meteo returned empty/invalid payload (coords ${key})`
        );
        return null;
      }

      weatherCache.set(key, {
        cachedAtMs: nowMs,
        data: parsed,
      });

      return parsed;
    } catch (error) {
      const errorName = error?.name || 'Error';
      const errorMessage = error?.message || 'Unknown error';
      const causeText = error?.cause?.code || error?.cause?.message || '';
      console.warn(
        `[weather] Open-Meteo fetch failed (attempt ${attempt}/${maxAttempts}, coords ${key}): ${errorName}: ${errorMessage}${causeText ? ` (cause: ${causeText})` : ''}`
      );
      if (attempt < maxAttempts) {
        continue;
      }
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}
