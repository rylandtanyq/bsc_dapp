const AUTH_TOKEN_STORAGE_KEY = 'member-auth-token';

export function readAuthToken() {
  if (typeof window === 'undefined') {
    return '';
  }

  return String(window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY) || '').trim();
}

export function writeAuthToken(token) {
  if (typeof window === 'undefined') {
    return;
  }

  const normalizedToken = String(token || '').trim();
  if (!normalizedToken) {
    window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    return;
  }

  window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, normalizedToken);
}

export function getAuthHeaders() {
  const token = readAuthToken();
  if (!token) {
    return {};
  }

  return {
    Authorization: `${token}`,
  };
}
