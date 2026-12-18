import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_BASE } from '@app/core/api/api-config';
import { ApiResponse, Paged, pageMetaOf } from '@app/core/api/api-response';
import { fetchAll } from '@app/core/api/fetch-all';
import { StatCardData } from '@app/core/models/dashboard.models';
import {
  Channel,
  RequesterChoice,
  Ticket,
  TicketDraft,
} from '@app/features/support/support.data';
import { TableRequest } from '@app/shared/ui/data-table/data-table';

const URL = `${API_BASE}/support`;

/** Talks to the support endpoints and unwraps the API's `{ data, meta }` envelope. */
@Injectable({ providedIn: 'root' })
export class SupportApi {
  private readonly http = inject(HttpClient);

  /** One page, with the search text and status filter applied by the server. */
  tickets(request: TableRequest): Observable<Paged<Ticket>> {
    let params = new HttpParams().set('page', request.page).set('limit', request.pageSize);
    if (request.q) {
      params = params.set('q', request.q);
    }
    if (request.filter !== 'All') {
      params = params.set('status', request.filter);
    }
    return this.http.get<ApiResponse<Ticket[]>>(`${URL}/tickets`, { params }).pipe(
      map((response) => {
        const items = response.data ?? [];
        return { items, meta: pageMetaOf(response.meta, items.length) };
      }),
    );
  }

  stats(): Observable<StatCardData[]> {
    return this.http
      .get<ApiResponse<StatCardData[]>>(`${URL}/tickets/stats`)
      .pipe(map((response) => response.data ?? []));
  }

  channels(): Observable<Channel[]> {
    return this.http
      .get<ApiResponse<Channel[]>>(`${URL}/channels`)
      .pipe(map((response) => response.data ?? []));
  }

  /** The customers the requester field suggests. */
  requesters(): Observable<RequesterChoice[]> {
    return fetchAll<RequesterChoice>(this.http, `${API_BASE}/users`, {
      sort: 'name',
      order: 'asc',
    }).pipe(map((users) => users.map(({ name, role }) => ({ name, role }))));
  }

  create(draft: TicketDraft): Observable<Ticket> {
    return this.http
      .post<ApiResponse<Ticket>>(`${URL}/tickets`, draft)
      .pipe(map((response) => response.data as Ticket));
  }

  /** Only the fields that changed. */
  update(id: string, changes: Partial<TicketDraft>): Observable<Ticket> {
    return this.http
      .patch<ApiResponse<Ticket>>(`${URL}/tickets/${id}`, changes)
      .pipe(map((response) => response.data as Ticket));
  }

  remove(id: string): Observable<void> {
    return this.http.delete(`${URL}/tickets/${id}`).pipe(map(() => undefined));
  }
}
