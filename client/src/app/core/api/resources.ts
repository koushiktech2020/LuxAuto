import { Signal, computed, effect, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { Paged } from '@app/core/api/api-response';
import { TableRequest } from '@app/shared/ui/data-table/data-table';

const EMPTY_PAGE: Paged<never> = {
  items: [],
  meta: { page: 1, limit: 0, total: 0, totalPages: 1 },
};

/**
 * Loads one page of a list whenever the table asks for a different one, and again whenever
 * `reloads` ticks (after an edit, or the Refresh button). Call it where injection is available,
 * e.g. in a field initialiser.
 *
 * - Nothing is fetched until the table reports its first request, so the page's own starting
 *   search (`?q=` from the header search) is used from the very first call.
 * - While a new page loads, the old rows stay on screen instead of flashing empty.
 */
export function pagedResource<T>(
  fetch: (request: TableRequest) => Observable<Paged<T>>,
  reloads: Signal<number>,
  onError?: (error: unknown) => void,
) {
  const request = signal<TableRequest | null>(null);

  const resource = rxResource({
    params: () => {
      const current = request();
      return current ? { current, reloads: reloads() } : undefined;
    },
    stream: ({ params }) => fetch(params.current),
  });

  const latest = linkedSignal<Paged<T> | undefined, Paged<T>>({
    // `value()` throws while the resource is in an error state, so only read it when there is one.
    source: () => (resource.hasValue() ? resource.value() : undefined),
    computation: (value, previous) => value ?? previous?.value ?? (EMPTY_PAGE as Paged<T>),
  });

  effect(() => {
    const error = resource.error();
    if (error) {
      onError?.(error);
    }
  });

  return {
    /** Set this from the table's `(requestChange)`. */
    request,
    rows: computed(() => latest().items),
    total: computed(() => latest().meta.total),
    loading: resource.isLoading,
  };
}

/**
 * Loads one value (statistics, a breakdown, a list that is not a table) and again whenever `key`
 * changes, keeping the old value while the new one loads. `key` is usually a reload counter; use an
 * object (a filter plus a counter) when the request depends on more than that.
 */
export function liveResource<T, K = number>(
  fetch: (key: K) => Observable<T>,
  key: Signal<K>,
  onError?: (error: unknown) => void,
  /** While this is false nothing is fetched; leave it out to load straight away. */
  enabled?: Signal<boolean>,
) {
  const resource = rxResource({
    params: () => (enabled && !enabled() ? undefined : { key: key() }),
    stream: ({ params }) => fetch(params.key),
  });

  const latest = linkedSignal<T | undefined, T | undefined>({
    source: () => (resource.hasValue() ? resource.value() : undefined),
    computation: (value, previous) => value ?? previous?.value,
  });

  effect(() => {
    const error = resource.error();
    if (error) {
      onError?.(error);
    }
  });

  return { value: latest, loading: resource.isLoading };
}
