export const MAX_UPLOAD_MB = 25;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

/**
 * Safely performs a fetch call expecting a JSON response, with one automatic
 * retry on transient warmup/high-demand responses.
 */
export async function safeFetchJson<T = any>(
  url: string,
  init: RequestInit,
  fallbackError: string
): Promise<T> {
  const maxAttempts = 2;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const headers = new Headers(init.headers || {});
    if (!headers.has('Accept')) {
      headers.set('Accept', 'application/json');
    }

    let resp: Response;
    try {
      resp = await fetch(url, {
        ...init,
        headers,
        credentials: 'same-origin',
      });
    } catch {
      if (attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      throw new Error('Network error while contacting the server. Please check your connection and try again.');
    }

    const rawText = await resp.text();
    const trimmed = rawText.trim();
    const contentType = (resp.headers.get('content-type') || '').toLowerCase();

    let parsed: any = null;
    if (
      trimmed &&
      (contentType.includes('application/json') ||
        trimmed.startsWith('{') ||
        trimmed.startsWith('['))
    ) {
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        parsed = null;
      }
    }

    if (parsed === null) {
      const lower = trimmed.toLowerCase();
      const looksLikeHtml =
        contentType.includes('text/html') ||
        lower.startsWith('<!doctype') ||
        lower.startsWith('<html');

      if (resp.status === 413) {
        throw new Error(
          `The uploaded file is too large (max ${MAX_UPLOAD_MB} MB). Please compress the file or paste the syllabus text directly.`
        );
      }

      const isTransientWarmup =
        resp.status === 502 ||
        resp.status === 503 ||
        resp.status === 504 ||
        lower.includes('starting server');

      if (isTransientWarmup && attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }

      if (isTransientWarmup) {
        throw new Error(
          'The server is temporarily busy or restarting. Please wait a few seconds and try again.'
        );
      }
      if (looksLikeHtml) {
        throw new Error(
          'The preview session interrupted the request. Please refresh the page and try again.'
        );
      }
      throw new Error(resp.ok ? fallbackError : `${fallbackError} (HTTP ${resp.status})`);
    }

    if (!resp.ok) {
      const errMsg =
        typeof parsed?.error === 'string' && parsed.error.trim()
          ? parsed.error.trim()
          : typeof parsed?.message === 'string' && parsed.message.trim()
          ? parsed.message.trim()
          : fallbackError;

      if ((resp.status === 429 || parsed?.retryable) && attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }
      throw new Error(errMsg);
    }

    return parsed as T;
  }

  throw new Error(fallbackError);
}
