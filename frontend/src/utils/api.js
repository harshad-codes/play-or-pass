const rawBaseUrl = (import.meta.env.VITE_API_URL || '').trim();

function normalizeApiBase(value) {
  if (!value) {
    return '/api';
  }

  const withoutTrailingSlashes = value.replace(/\/+$/, '');
  if (withoutTrailingSlashes.endsWith('/api')) {
    return withoutTrailingSlashes;
  }

  return `${withoutTrailingSlashes}/api`;
}

export const API_BASE_URL = normalizeApiBase(rawBaseUrl);

export function apiUrl(path) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}
