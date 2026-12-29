const TOKEN_KEY = 'playorpass_token';
const USER_KEY = 'playorpass_user';

function toSafeUser(user) {
  if (!user || typeof user !== 'object') {
    return null;
  }

  return {
    id: user.id ?? user._id ?? null,
    name: typeof user.name === 'string' ? user.name : '',
    email: typeof user.email === 'string' ? user.email : '',
    role: typeof user.role === 'string' ? user.role : 'player',
    createdAt: user.createdAt ?? null,
    updatedAt: user.updatedAt ?? null,
  };
}

export function getStoredAuth() {
  try {
    const token = window.localStorage.getItem(TOKEN_KEY);
    const rawUser = window.localStorage.getItem(USER_KEY);

    if (!token) {
      return { token: null, user: null };
    }

    let user = null;
    if (rawUser) {
      try {
        user = toSafeUser(JSON.parse(rawUser));
      } catch {
        window.localStorage.removeItem(USER_KEY);
        user = null;
      }
    }

    return { token, user };
  } catch {
    return { token: null, user: null };
  }
}

export function saveStoredAuth(token, user) {
  const safeUser = toSafeUser(user);

  try {
    window.localStorage.setItem(TOKEN_KEY, token);
    if (safeUser) {
      window.localStorage.setItem(USER_KEY, JSON.stringify(safeUser));
    } else {
      window.localStorage.removeItem(USER_KEY);
    }
  } catch {
    // Ignore storage errors (e.g., private browsing restrictions).
  }

  return safeUser;
}

export function clearStoredAuth() {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(USER_KEY);
  } catch {
    // Ignore storage errors.
  }
}
