/**
 * HTTP client for the Laravel JSON API (server/routes/api.php).
 *
 * VITE_USE_MOCKS=false (the default in .env.development) talks to VITE_API_BASE_URL;
 * VITE_USE_MOCKS=true keeps the original localStorage demo with no backend.
 * The bearer token comes from the auth store and is attached to every request.
 */
export const API_BASE_URL: string = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:8000/api/v1'
).replace(/\/$/, '');

export const USE_MOCKS: boolean = ((import.meta.env.VITE_USE_MOCKS as string | undefined) ?? 'false') === 'true';

export interface ApiError {
  status: number;
  message: string;
  errors?: Record<string, string[]>;
}

export class HttpError extends Error implements ApiError {
  status: number;
  errors?: Record<string, string[]>;

  constructor(status: number, message: string, errors?: Record<string, string[]>) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.errors = errors;
  }
}

/** Human-readable message for any thrown value (server validation errors included). */
export const errorMessage = (error: unknown, fallback = 'Something went wrong'): string => {
  if (error instanceof HttpError) {
    const first = error.errors ? Object.values(error.errors).flat()[0] : undefined;
    return first ?? error.message ?? fallback;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
};

let tokenProvider: () => string | null = () => null;
let unauthorizedHandler: () => void = () => undefined;

/** Wired by the auth store so this module has no store dependency. */
export const configureHttp = (options: { token: () => string | null; onUnauthorized: () => void }): void => {
  tokenProvider = options.token;
  unauthorizedHandler = options.onUnauthorized;
};

type Query = Record<string, string | number | undefined>;

const buildUrl = (path: string, query?: Query): string => {
  const url = new URL(`${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`);
  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== '') url.searchParams.set(key, String(value));
    });
  }
  return url.toString();
};

const request = async <T>(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  options?: { body?: unknown; query?: Query; auth?: boolean },
): Promise<T> => {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options?.body !== undefined) headers['Content-Type'] = 'application/json';
  const token = options?.auth === false ? null : tokenProvider();
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options?.query), {
      method,
      headers,
      body: options?.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new HttpError(0, `Cannot reach the API at ${API_BASE_URL}. Is the server running?`);
  }

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const body = (data ?? {}) as { message?: string; errors?: Record<string, string[]> };
    if (response.status === 401 && token) unauthorizedHandler();
    throw new HttpError(response.status, body.message || `${method} ${path} failed (${response.status})`, body.errors);
  }
  return data as T;
};

/** Multipart upload (FormData) with the bearer token; same error handling as JSON calls. */
const upload = async <T>(path: string, form: FormData): Promise<T> => {
  const token = tokenProvider();
  let response: Response;
  try {
    response = await fetch(buildUrl(path), {
      method: 'POST',
      headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: form,
    });
  } catch {
    throw new HttpError(0, `Cannot reach the API at ${API_BASE_URL}. Is the server running?`);
  }
  const data = (await response.json().catch(() => null)) as (T & { message?: string; errors?: unknown }) | null;
  if (!response.ok) {
    if (response.status === 401 && token) unauthorizedHandler();
    const raw = data?.errors;
    const errors = Array.isArray(raw) ? { files: raw.map(String) } : (raw as Record<string, string[]> | undefined);
    throw new HttpError(response.status, data?.message || `Upload failed (${response.status})`, errors);
  }
  return data as T;
};

/** Authenticated file download (blob) → triggers the browser's save dialog. */
const download = async (path: string, fileName: string): Promise<void> => {
  const token = tokenProvider();
  const response = await fetch(buildUrl(path), { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!response.ok) throw new HttpError(response.status, `Download failed (${response.status})`);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // revoking immediately can abort the save (empty file) — give the browser time to read the blob
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

export const http = {
  upload,
  download,
  get: <T>(path: string, query?: Query): Promise<T> => request<T>('GET', path, { query }),
  post: <T>(path: string, body?: unknown, options?: { auth?: boolean }): Promise<T> =>
    request<T>('POST', path, { body: body ?? {}, auth: options?.auth }),
  patch: <T>(path: string, body: unknown): Promise<T> => request<T>('PATCH', path, { body }),
  put: <T>(path: string, body: unknown): Promise<T> => request<T>('PUT', path, { body }),
  delete: (path: string): Promise<void> => request<void>('DELETE', path),
};
