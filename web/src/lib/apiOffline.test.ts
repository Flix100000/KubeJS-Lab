import { afterEach, expect, test, vi } from 'vitest';
import { ApiError, getMe, isOffline, OfflineError } from './api';

afterEach(() => vi.unstubAllGlobals());

test('a request that gets no answer at all is "offline"', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
  const error = await getMe().catch((e: unknown) => e);
  expect(error).toBeInstanceOf(OfflineError);
  expect(isOffline(error)).toBe(true);
});

test('the game answering "gone" or "too slow" is offline too', () => {
  expect(isOffline(new ApiError(503, 'shutting down'))).toBe(true);
  expect(isOffline(new ApiError(504, 'no answer in time'))).toBe(true);
});

test('a bug in the page is not "the game is gone"', () => {
  expect(isOffline(new TypeError("Cannot read properties of undefined (reading 'kind')"))).toBe(false);
  expect(isOffline(new ApiError(429, 'Too many requests at once'))).toBe(false);
});
