import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_BASE } from '@app/core/api/api-config';
import { ApiResponse, Paged, pageMetaOf } from '@app/core/api/api-response';
import { fetchAll } from '@app/core/api/fetch-all';
import { StatCardData } from '@app/core/models/dashboard.models';
import { AppUser, UserDraft } from '@app/features/users/users.data';
import { TableRequest } from '@app/shared/ui/data-table/data-table';

const URL = `${API_BASE}/users`;

/** Talks to the user (customer) endpoints and unwraps the API's `{ data, meta }` envelope. */
@Injectable({ providedIn: 'root' })
export class UsersApi {
  private readonly http = inject(HttpClient);

  /** One page, with the search text and status filter applied by the server. */
  list(request: TableRequest): Observable<Paged<AppUser>> {
    let params = new HttpParams().set('page', request.page).set('limit', request.pageSize);
    if (request.q) {
      params = params.set('q', request.q);
    }
    if (request.filter !== 'All') {
      params = params.set('status', request.filter);
    }
    return this.http.get<ApiResponse<AppUser[]>>(URL, { params }).pipe(
      map((response) => {
        const items = response.data ?? [];
        return { items, meta: pageMetaOf(response.meta, items.length) };
      }),
    );
  }

  /** Every user (for the CSV export). */
  all(): Observable<AppUser[]> {
    return fetchAll<AppUser>(this.http, URL);
  }

  stats(): Observable<StatCardData[]> {
    return this.http
      .get<ApiResponse<StatCardData[]>>(`${URL}/stats`)
      .pipe(map((response) => response.data ?? []));
  }

  create(draft: UserDraft): Observable<AppUser> {
    return this.http
      .post<ApiResponse<AppUser>>(URL, draft)
      .pipe(map((response) => response.data as AppUser));
  }

  /** Only the fields that changed. */
  update(id: string, changes: Partial<UserDraft>): Observable<AppUser> {
    return this.http
      .patch<ApiResponse<AppUser>>(`${URL}/${id}`, changes)
      .pipe(map((response) => response.data as AppUser));
  }

  remove(id: string): Observable<void> {
    return this.http.delete(`${URL}/${id}`).pipe(map(() => undefined));
  }
}
