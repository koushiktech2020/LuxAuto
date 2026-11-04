import { HttpClient } from '@angular/common/http';
import { EMPTY, Observable, expand, map, reduce } from 'rxjs';
import { ApiResponse, Paged, pageMetaOf } from '@app/core/api/api-response';

/** The server's largest page; walking a whole list asks for pages of exactly this size. */
const MAX_PAGE_SIZE = 100;

/**
 * Every row of a list endpoint, fetched page by page. For things that need the whole list at
 * once (a CSV export, the options of a drop-down), not for tables, which page on the server.
 */
export function fetchAll<T>(
  http: HttpClient,
  url: string,
  params: Record<string, string | number> = {},
): Observable<T[]> {
  const page = (number: number): Observable<Paged<T>> =>
    http
      .get<ApiResponse<T[]>>(url, { params: { ...params, page: number, limit: MAX_PAGE_SIZE } })
      .pipe(
        map((response) => {
          const items = response.data ?? [];
          return { items, meta: pageMetaOf(response.meta, items.length) };
        }),
      );

  return page(1).pipe(
    expand((current) =>
      current.meta.page < current.meta.totalPages ? page(current.meta.page + 1) : EMPTY,
    ),
    reduce((all, current) => all.concat(current.items), [] as T[]),
  );
}
