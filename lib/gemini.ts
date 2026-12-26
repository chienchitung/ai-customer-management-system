// Calls Gemini from the browser with the user's own key.

const API = 'https://generativelanguage.googleapis.com/v1beta/models';
const MODEL = 'gemini-3.8-flash';
const RETRIES = 2;

export type GeminiProblem = 'own_key_invalid' | 'own_key_quota' | 'rate_limited' | 'network' | 'bad_response' | 'upstream_error';
export class GeminiError extends Error { constructor(public code: GeminiProblem, public detail?: string) { super(code); } }

export interface GeminiRequest {
  contents: { role: 'user' | 'model'; text: string }[];
  systemInstruction?: string;
  responseSchema?: object;
}

const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const stop = () => { clearTimeout(id); reject(new DOMException('Aborted', 'AbortError')); };
  const id = setTimeout(() => { signal?.removeEventListener('abort', stop); resolve(); }, ms);
  signal?.addEventListener('abort', stop, { once: true });
});

const problemOf = async (res: Response): Promise<GeminiError> => {
  const body = await res.text().catch(() => '');
  let detail: string | undefined;
  try { detail = String(JSON.parse(body).error.message).split('\n')[0].slice(0, 160); } catch { /* not the usual error format */ }
  if (res.status === 401 || res.status === 403 || /API_KEY_INVALID/.test(body)) return new GeminiError('own_key_invalid', detail);
  if (res.status === 429) return new GeminiError('own_key_quota');
  if (res.status === 503) return new GeminiError('rate_limited');
  return new GeminiError('upstream_error', detail);
};

const call = async (key: string, method: string, request: GeminiRequest, signal?: AbortSignal): Promise<Response> => {
  const body = JSON.stringify({
    contents: request.contents.map(c => ({ role: c.role, parts: [{ text: c.text }] })),
    ...(request.systemInstruction ? { systemInstruction: { parts: [{ text: request.systemInstruction }] } } : {}),
    ...(request.responseSchema ? { generationConfig: { responseMimeType: 'application/json', responseSchema: request.responseSchema } } : {}),
  });
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(`${API}/${MODEL}:${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body, signal, referrerPolicy: 'strict-origin-when-cross-origin' });
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
      throw new GeminiError('network');
    }
    if (res.ok) return res;
    // Only an overloaded service is worth another try; a used-up quota would just be used up further.
    if (res.status !== 503 || attempt >= RETRIES) throw await problemOf(res);
    await wait(1500 * 2 ** attempt, signal);
  }
};

interface Reply { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[]; error?: { message?: string } }
const textOf = (reply: Reply) => (reply.candidates?.[0]?.content?.parts ?? []).filter(p => !p.thought).map(p => p.text ?? '').join('');

export const askGemini = async (key: string, request: GeminiRequest, signal?: AbortSignal): Promise<string> => {
  const text = textOf(await (await call(key, 'generateContent', request, signal)).json()).trim();
  if (!text) throw new GeminiError('bad_response');
  return text;
};

/** Yields the pieces of the answer as they arrive. */
export async function* streamGemini(key: string, request: GeminiRequest, signal?: AbortSignal): AsyncGenerator<string> {
  const res = await call(key, 'streamGenerateContent?alt=sse', request, signal);
  if (!res.body) throw new GeminiError('bad_response');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    buffer += done ? '\n' : decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const reply: Reply = JSON.parse(line.slice(5));
      if (reply.error) throw new GeminiError('upstream_error', reply.error.message?.split('\n')[0].slice(0, 160));
      const text = textOf(reply);
      if (text) yield text;
    }
    if (done) return;
  }
}

/** Sends one tiny request, since a key can exist and still not be allowed to generate. A used-up quota means the key works. */
export const testGeminiKey = async (key: string): Promise<void> => {
  try {
    await call(key, 'generateContent', { contents: [{ role: 'user', text: 'Reply with OK.' }] }, AbortSignal.timeout(30_000));
  } catch (e) {
    if (e instanceof GeminiError && e.code === 'own_key_quota') return;
    throw e instanceof GeminiError ? e : new GeminiError('network');
  }
};
