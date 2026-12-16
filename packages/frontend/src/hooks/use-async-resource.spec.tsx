import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DataAccessError } from '@/data';

import { useAsyncResource } from './use-async-resource';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const failure = new DataAccessError('network', 'Could not load the list.');

describe('useAsyncResource', () => {
  it('reports loading while the first request is running', () => {
    const pending = deferred<string[]>();
    const load = () => pending.promise;
    const { result } = renderHook(() => useAsyncResource(load));
    expect(result.current.status).toBe('loading');
  });

  it('reports the data once it has loaded', async () => {
    const load = vi.fn(async () => ['a']);
    const { result } = renderHook(() => useAsyncResource(load));

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current).toMatchObject({
      data: ['a'],
      isRefreshing: false,
      refreshError: null,
    });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('reports a failure as an error, not as loading or as empty', async () => {
    const load = vi.fn(async (): Promise<string[]> => {
      throw failure;
    });
    const { result } = renderHook(() => useAsyncResource(load));

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current).toMatchObject({
      error: 'Could not load the list.',
    });
    // No automatic retry: the failure stays until the user asks again.
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('does not show the text of an unexpected error', async () => {
    const load = async (): Promise<string[]> => {
      throw new Error('internal detail');
    };
    const { result } = renderHook(() => useAsyncResource(load));

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current).toMatchObject({
      error: 'The data service could not complete the request. Try again.',
    });
  });

  it('recovers when the user retries after a failure', async () => {
    const load = vi
      .fn<() => Promise<string[]>>()
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(['a']);
    const { result } = renderHook(() => useAsyncResource(load));
    await waitFor(() => expect(result.current.status).toBe('error'));

    act(() => result.current.reload());
    expect(result.current.status).toBe('loading');

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current).toMatchObject({ data: ['a'] });
  });

  it('keeps the data on screen while it reloads', async () => {
    const second = deferred<string[]>();
    const load = vi
      .fn<() => Promise<string[]>>()
      .mockResolvedValueOnce(['a'])
      .mockReturnValueOnce(second.promise);
    const { result } = renderHook(() => useAsyncResource(load));
    await waitFor(() => expect(result.current.status).toBe('ready'));

    act(() => result.current.reload());
    expect(result.current).toMatchObject({
      status: 'ready',
      data: ['a'],
      isRefreshing: true,
    });

    await act(async () => second.resolve(['a', 'b']));
    expect(result.current).toMatchObject({
      status: 'ready',
      data: ['a', 'b'],
      isRefreshing: false,
    });
  });

  it('keeps the earlier data and reports the failure when a reload fails', async () => {
    const load = vi
      .fn<() => Promise<string[]>>()
      .mockResolvedValueOnce(['a'])
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(['b']);
    const { result } = renderHook(() => useAsyncResource(load));
    await waitFor(() => expect(result.current.status).toBe('ready'));

    act(() => result.current.reload());
    await waitFor(() =>
      expect(result.current).toMatchObject({
        status: 'ready',
        data: ['a'],
        isRefreshing: false,
        refreshError: 'Could not load the list.',
      })
    );

    act(() => result.current.reload());
    await waitFor(() =>
      expect(result.current).toMatchObject({
        data: ['b'],
        refreshError: null,
      })
    );
  });

  it('starts again, without the old data, for a different question', async () => {
    const first = vi.fn(async () => ['first']);
    const second = deferred<string[]>();
    const { result, rerender } = renderHook(
      ({ load }) => useAsyncResource(load),
      { initialProps: { load: first as () => Promise<string[]> } }
    );
    await waitFor(() => expect(result.current.status).toBe('ready'));

    rerender({ load: () => second.promise });
    expect(result.current.status).toBe('loading');
  });

  it('ignores an answer that arrives after a newer question was asked', async () => {
    const slow = deferred<string[]>();
    const loadSlow = () => slow.promise;
    const loadFast = async () => ['fast'];
    const { result, rerender } = renderHook(
      ({ load }) => useAsyncResource(load),
      { initialProps: { load: loadSlow as () => Promise<string[]> } }
    );

    rerender({ load: loadFast });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await act(async () => slow.resolve(['slow']));

    expect(result.current).toMatchObject({ data: ['fast'] });
  });
});