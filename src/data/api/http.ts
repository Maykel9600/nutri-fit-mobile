export type NetworkErrorKind = 'offline' | 'timeout' | 'http' | 'parse';

export class NetworkError extends Error {
  constructor(
    public readonly kind: NetworkErrorKind,
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'NetworkError';
  }
}

/** Errores en los que tiene sentido recurrir a la caché local. */
export function isConnectivityError(e: unknown): boolean {
  return (
    e instanceof NetworkError &&
    (e.kind === 'offline' || e.kind === 'timeout' || (e.kind === 'http' && (e.status ?? 0) >= 500))
  );
}

export interface GetJsonOptions {
  headers?: Record<string, string>;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export type FetchJson = <T>(url: string, opts?: GetJsonOptions) => Promise<T>;

const DEFAULT_TIMEOUT_MS = 10_000;

/** fetch con timeout, cancelación y errores tipados. */
export const getJson: FetchJson = async <T>(url: string, opts: GetJsonOptions = {}): Promise<T> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const onExternalAbort = () => controller.abort();
  opts.signal?.addEventListener('abort', onExternalAbort);

  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Accept: 'application/json', ...opts.headers },
      signal: controller.signal,
    });
  } catch (e) {
    if (opts.signal?.aborted) throw e; // cancelado desde fuera (p. ej. TanStack Query)
    if (controller.signal.aborted) throw new NetworkError('timeout', 'La petición tardó demasiado.');
    throw new NetworkError('offline', 'Sin conexión a internet.');
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onExternalAbort);
  }

  if (!res.ok) throw new NetworkError('http', `Error del servidor (${res.status}).`, res.status);
  try {
    return (await res.json()) as T;
  } catch {
    throw new NetworkError('parse', 'Respuesta inesperada del servidor.');
  }
};
