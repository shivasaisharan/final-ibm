import axios from 'axios';
import supabase, { isSupabaseConfigured } from '../lib/supabaseClient';

const DEFAULT_LOCAL_API_URL = 'http://localhost:8000/api/v1';

function normalizeApiBaseUrl(rawUrl) {
  const trimmed = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/\/api\/v1$/i.test(trimmed)) return trimmed;
  return `${trimmed}/api/v1`;
}

const rawConfiguredApiUrl = normalizeApiBaseUrl(
  import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL
);

const isLocalHostRuntime =
  typeof window !== 'undefined' &&
  ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);

const isPointingToLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(
  rawConfiguredApiUrl
);

export const isMissingProductionApiConfig = Boolean(
  import.meta.env.PROD &&
  !isLocalHostRuntime &&
  (!rawConfiguredApiUrl || isPointingToLocalhost)
);

const API_BASE_URL = rawConfiguredApiUrl || DEFAULT_LOCAL_API_URL;
export const BACKEND_ORIGIN = API_BASE_URL.replace(/\/api\/v1$/i, '');

if (isMissingProductionApiConfig) {
  console.error(
    '[End-to-End Config Error] Missing production backend URL. Set VITE_API_BASE_URL in Vercel -> Project Settings -> Environment Variables (e.g. https://your-backend.onrender.com/api/v1) and redeploy.'
  );
}

/**
 * Resolves a relative backend path (/api/v1/... or /uploads/...) against the configured backend origin.
 */
export function resolveApiUrl(path) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  if (cleanPath.startsWith('/api/v1')) {
    return `${BACKEND_ORIGIN}${cleanPath}`;
  }
  return `${BACKEND_ORIGIN}${cleanPath}`;
}

/**
 * Produces actionable error feedback for API / authentication / network failures.
 */
export function getApiErrorMessage(err, fallback = 'Request failed. Please try again.') {
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string' && detail.trim()) {
    return detail;
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const firstMsg = detail.map((item) => item?.msg).filter(Boolean).join('; ');
    if (firstMsg) return firstMsg;
  }

  // No HTTP response received -> backend unreachable, missing VITE_API_BASE_URL, or CORS block
  if (!err?.response) {
    if (isMissingProductionApiConfig) {
      return 'Backend API is not configured for this deployed app. Set VITE_API_BASE_URL in Vercel Environment Variables to your live backend URL and redeploy.';
    }
    return `Unable to reach the backend server (${BACKEND_ORIGIN}). Please check that the backend is online and allows this domain (CORS).`;
  }

  return err?.message || fallback;
}

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Checks if a JWT is expired or expiring within bufferSeconds
 */
function isJwtExpired(token, bufferSeconds = 15) {
  if (!token || typeof token !== 'string') return true;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false; // not a standard JWT, don't treat as expired
    let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) {
      base64 += '=';
    }
    const payload = JSON.parse(atob(base64));
    if (payload.exp) {
      return Date.now() / 1000 >= payload.exp - bufferSeconds;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Retrieve the active auth token with automatic fallback across:
 * 1. Existing smart_recruit_token in localStorage (if valid)
 * 2. Active Supabase session from supabase.auth.getSession()
 * 3. Supabase localStorage token cache (sb-*-auth-token)
 */
export async function getValidAuthToken() {
  let token = localStorage.getItem('smart_recruit_token');

  // If token is present and not expired, use it immediately
  if (token && !isJwtExpired(token)) {
    return token;
  }

  // If token is absent or expired, attempt to get it from Supabase session
  if (isSupabaseConfigured) {
    try {
      const { data } = await supabase.auth.getSession();
      if (data?.session?.access_token) {
        token = data.session.access_token;
        localStorage.setItem('smart_recruit_token', token);
        return token;
      }
    } catch (e) {
      console.warn('Error reading Supabase session:', e);
    }
  }

  // Fallback: Check localStorage for any sb-*-auth-token entries
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
        const itemStr = localStorage.getItem(key);
        if (itemStr) {
          const parsed = JSON.parse(itemStr);
          const sbToken = parsed?.access_token || parsed?.currentSession?.access_token;
          if (sbToken && !isJwtExpired(sbToken)) {
            localStorage.setItem('smart_recruit_token', sbToken);
            return sbToken;
          }
        }
      }
    }
  } catch {
    // ignore parsing errors
  }

  // Return existing token even if near expiry if no other valid token was found
  return token || null;
}

export function hasValidStoredToken() {
  const token = localStorage.getItem('smart_recruit_token');
  return Boolean(token && !isJwtExpired(token));
}

api.interceptors.request.use(async (config) => {
  const token = await getValidAuthToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const reqUrl = originalRequest?.url || '';
    const isAuthCredentialEndpoint =
      reqUrl.includes('/auth/candidate/login') ||
      reqUrl.includes('/auth/hr/login') ||
      reqUrl.includes('/auth/candidate/register') ||
      reqUrl.includes('/auth/hr/register');

    // Handle token expiration & retry once on 401 when Supabase session refresh is available
    if (error.response?.status === 401 && originalRequest && !originalRequest._retry && !isAuthCredentialEndpoint) {
      originalRequest._retry = true;
      if (isSupabaseConfigured) {
        try {
          const { data, error: refreshError } = await supabase.auth.refreshSession();
          if (!refreshError && data?.session?.access_token) {
            const newToken = data.session.access_token;
            localStorage.setItem('smart_recruit_token', newToken);
            originalRequest.headers.Authorization = `Bearer ${newToken}`;
            return api(originalRequest);
          }
        } catch (refreshErr) {
          console.warn('Supabase session refresh failed on 401:', refreshErr);
        }
      }

      // Genuine 401 after retry/fallback: clear invalid session token & notify AuthContext cleanly
      localStorage.removeItem('smart_recruit_token');
      localStorage.removeItem('smart_recruit_user');
      window.dispatchEvent(new CustomEvent('auth:session-expired', {
        detail: { message: error.response?.data?.detail || 'Session expired' }
      }));
    }

    // Never clear valid session tokens for unrelated 403 authorization errors;
    // only clear if the underlying user account no longer exists.
    if (error.response?.status === 401 || error.response?.status === 403) {
      const detail = error.response.data?.detail;
      if (typeof detail === 'string' && detail.includes("User associated with token no longer exists")) {
        localStorage.removeItem('smart_recruit_token');
        localStorage.removeItem('smart_recruit_user');
        window.dispatchEvent(new CustomEvent('auth:session-expired', { detail: { message: detail } }));
      }
    }
    return Promise.reject(error);
  }
);

export default api;
