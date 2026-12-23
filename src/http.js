const MAX_WAIT_MS = 5 * 60 * 1000;
const MAX_URGENT_WAIT_MS = 10 * 1000;

export class HttpError extends Error {
  constructor(url, status, retryAfterMs) {
    super(`${new URL(url).hostname} antwortet mit Status ${status}`);
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

/**
 * Fragt fremde Server höflich ab: je Host immer nur eine Anfrage gleichzeitig,
 * dazwischen eine Pause, und nach „zu viele Anfragen“ so lange Ruhe wie verlangt.
 */
export function createHttp({ userAgent, pauseMs = 1000, backoffMs = 5000, fetch = globalThis.fetch }) {
  const hosts = new Map();

  function inTurn(url, job) {
    const { host } = new URL(url);
    const previous = hosts.get(host) ?? Promise.resolve();
    const result = previous.then(job);
    hosts.set(host, result.catch(() => {}).then(() => sleep(pauseMs)));
    return result;
  }

  async function request(url, read) {
    const response = await fetch(url, {
      headers: { 'User-Agent': userAgent },
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      const seconds = Number(response.headers.get('retry-after'));
      throw new HttpError(url, response.status, seconds > 0 ? seconds * 1000 : undefined);
    }
    return read(response);
  }

  const get = (url, read, attempts = 4) => inTurn(url, async () => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await request(url, read);
      } catch (error) {
        const temporary = error.status === 429 || error.status === 503;
        if (!temporary || attempt >= attempts) throw error;
        await sleep(Math.min(MAX_WAIT_MS, Math.max(error.retryAfterMs ?? 0, backoffMs * 2 ** attempt)));
      }
    }
  });

  return {
    /** Für Anfragen, auf die gerade jemand wartet: ohne Schlange, höchstens eine kurze Wiederholung. */
    async urgentJson(url) {
      const read = (response) => response.json();
      try {
        return await request(url, read);
      } catch (error) {
        if (!(error.retryAfterMs <= MAX_URGENT_WAIT_MS)) throw error;
        await sleep(error.retryAfterMs);
        return request(url, read);
      }
    },
    text: (url) => get(url, (response) => response.text()),
    json: (url) => get(url, (response) => response.json()),
    // Auf Bilder wartet jemand, daher hier keine langen Wiederholungen.
    bytes: (url, maxBytes) => get(url, async (response) => {
      if (Number(response.headers.get('content-length')) > maxBytes) {
        await response.body?.cancel();
        throw new Error('Datei ist zu groß');
      }
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length > maxBytes) throw new Error('Datei ist zu groß');
      return bytes;
    }, 1),
  };
}

const sleep = (ms) => new Promise((resolve) => {
  setTimeout(resolve, ms).unref();
});
