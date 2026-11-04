import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_BASE } from '@app/core/api/api-config';
import { ApiResponse } from '@app/core/api/api-response';
import { fetchAll } from '@app/core/api/fetch-all';
import { StatCardData } from '@app/core/models/dashboard.models';
import {
  ContentDraft,
  ContentInsights,
  ContentItem,
  ContentStatus,
} from '@app/features/content/content.data';

const URL = `${API_BASE}/content`;

/** Talks to the content endpoints and unwraps the API's `{ data, meta }` envelope. */
@Injectable({ providedIn: 'root' })
export class ContentApi {
  private readonly http = inject(HttpClient);

  /**
   * The whole library, newest change first, optionally only one status. The page shows every
   * card at once rather than paging, so this walks all the server's pages.
   */
  library(status: 'All' | ContentStatus): Observable<ContentItem[]> {
    return fetchAll<ContentItem>(this.http, URL, status === 'All' ? {} : { status });
  }

  /** The most-viewed pieces, for the "Most viewed" panel. */
  topViewed(limit = 4): Observable<ContentItem[]> {
    const params = new HttpParams().set('sort', 'views').set('order', 'desc').set('limit', limit);
    return this.http
      .get<ApiResponse<ContentItem[]>>(URL, { params })
      .pipe(map((response) => response.data ?? []));
  }

  stats(): Observable<StatCardData[]> {
    return this.http
      .get<ApiResponse<StatCardData[]>>(`${URL}/stats`)
      .pipe(map((response) => response.data ?? []));
  }

  insights(): Observable<ContentInsights> {
    return this.http
      .get<ApiResponse<ContentInsights>>(`${URL}/insights`)
      .pipe(map((response) => response.data ?? { byType: [] }));
  }

  create(draft: ContentDraft): Observable<ContentItem> {
    return this.http
      .post<ApiResponse<ContentItem>>(URL, draft)
      .pipe(map((response) => response.data as ContentItem));
  }

  /** Only the fields that changed. */
  update(id: string, changes: Partial<ContentDraft>): Observable<ContentItem> {
    return this.http
      .patch<ApiResponse<ContentItem>>(`${URL}/${id}`, changes)
      .pipe(map((response) => response.data as ContentItem));
  }

  remove(id: string): Observable<void> {
    return this.http.delete(`${URL}/${id}`).pipe(map(() => undefined));
  }
}
