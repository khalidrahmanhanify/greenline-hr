// One small wrapper around fetch. The server answers errors as { error, code },
// where code is the Oracle error number when Oracle itself refused something.
export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

type Listener = () => void;
let onSignedOut: Listener = () => {};
/** Called by the auth provider: what to do when the server says "please sign in". */
export function setSignedOutListener(listener: Listener) {
  onSignedOut = listener;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'The server cannot be reached. Is it running?');
  }

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* an empty answer is fine */
  }

  if (!res.ok) {
    const info = (data ?? {}) as { error?: string; code?: string };
    if (res.status === 401 && !path.startsWith('/auth/login')) onSignedOut();
    throw new ApiError(res.status, info.error ?? `Something went wrong (${res.status}).`, info.code);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body: unknown = {}) => request<T>('POST', path, body),
  put: <T>(path: string, body: unknown = {}) => request<T>('PUT', path, body),
  del: <T>(path: string) => request<T>('DELETE', path),
};

export const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong.');
