import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanAiKey } from '../lib/aiKey';
import { GeminiError, askGemini, streamGemini, testGeminiKey } from '../lib/gemini';
import { searchCustomers } from '../lib/customerSearch';
import { Customer, CustomerStatus, InteractionType } from '../types';

const request = { contents: [{ role: 'user' as const, text: 'hi' }] };
const mockFetch = (...replies: Response[]) => {
  const fn = vi.fn(async (_url: string, _init: RequestInit) => replies.shift()!);
  vi.stubGlobal('fetch', fn);
  return fn;
};
const reply = (parts: object[]) => ({ candidates: [{ content: { parts } }] });
const codeOf = (p: Promise<unknown>) => p.then(() => null, e => (e instanceof GeminiError ? e.code : e.name));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('own Gemini key', () => {
  it('accepts a pasted key with quotes or spaces, and nothing that is not a key', () => {
    expect(cleanAiKey(' "AIzaSyTest_0123456789-abcdef"\n')).toBe('AIzaSyTest_0123456789-abcdef');
    expect(cleanAiKey('AQ.Test0123456789abcdefghijk')).toBe('AQ.Test0123456789abcdefghijk');
    for (const bad of ['', 'short', 'two words in this long pasted text', '金鑰金鑰金鑰金鑰金鑰金鑰金鑰金鑰金鑰金鑰金鑰']) expect(cleanAiKey(bad)).toBeNull();
  });

  it('reads a stream cut anywhere, also inside a character, and leaves out the model\'s thoughts', async () => {
    const bytes = new TextEncoder().encode([reply([{ text: 'hmm', thought: true }]), reply([{ text: '客戶' }]), reply([{ text: '很滿意' }])].map(r => `data: ${JSON.stringify(r)}\r\n\r\n`).join(''));
    for (const size of [1, 7, 50]) {
      const body = new ReadableStream({ start(c) { for (let i = 0; i < bytes.length; i += size) c.enqueue(bytes.slice(i, i + size)); c.close(); } });
      mockFetch(new Response(body));
      let text = '';
      for await (const piece of streamGemini('k', request)) text += piece;
      expect(text).toBe('客戶很滿意');
    }
  });

  it('sends the key in a header, never in the address', async () => {
    const fn = mockFetch(Response.json(reply([{ text: ' ok ' }])));
    expect(await askGemini('secret-key', { ...request, systemInstruction: 's', responseSchema: { type: 'OBJECT' } })).toBe('ok');
    const [url, init] = fn.mock.calls[0];
    expect(url).not.toContain('secret-key');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('secret-key');
    expect(JSON.parse(init.body as string)).toMatchObject({ systemInstruction: { parts: [{ text: 's' }] }, generationConfig: { responseMimeType: 'application/json' } });
  });

  it('names the problem, and only retries an overloaded service', async () => {
    const fail = (status: number, message = 'x', reason = '') => Response.json({ error: { message, details: [{ reason }] } }, { status });
    mockFetch(fail(400, 'API key not valid.', 'API_KEY_INVALID'));
    expect(await codeOf(askGemini('k', request))).toBe('own_key_invalid');
    mockFetch(fail(403));
    expect(await codeOf(testGeminiKey('k'))).toBe('own_key_invalid');
    const quota = mockFetch(fail(429));
    expect(await codeOf(askGemini('k', request))).toBe('own_key_quota');
    expect(quota).toHaveBeenCalledTimes(1);
    mockFetch(fail(429));
    expect(await codeOf(testGeminiKey('k'))).toBeNull(); // the key itself works
    mockFetch(Response.json({ promptFeedback: { blockReason: 'SAFETY' } }));
    expect(await codeOf(askGemini('k', request))).toBe('bad_response');
    vi.useFakeTimers();
    const busy = mockFetch(fail(503), Response.json(reply([{ text: 'later' }])));
    const answer = askGemini('k', request);
    await vi.runAllTimersAsync();
    expect(await answer).toBe('later');
    expect(busy).toHaveBeenCalledTimes(2);
  });
});

describe('customer search', () => {
  const make = (id: string, over: Partial<Customer> = {}): Customer => ({ id, name: id, company: 'Acme', email: '', status: CustomerStatus.LEAD, lastContact: '2026-01-01', interactions: [], ...over });
  const list = [make('Amy', { interactions: [{ id: '1', type: InteractionType.NOTE, date: '2026-01-01', summary: 'Knows Bob from the fair' }] }), make('Bob', { lastContact: '2026-02-01' }), make('Cat', { products: [{ id: 'p', name: 'Cold chain tracker' }] })];
  it('puts names before notes and says where the words were found', () => {
    expect(searchCustomers(list, 'bob').map(h => [h.customer.id, h.found])).toEqual([['Bob', undefined], ['Amy', 'Knows Bob from the fair']]);
    expect(searchCustomers(list, 'acme cold').map(h => h.customer.id)).toEqual(['Cat']);
    expect(searchCustomers(list, 'nobody')).toEqual([]);
    expect(searchCustomers(list, ' ')[0].customer.id).toBe('Bob');
  });
});
