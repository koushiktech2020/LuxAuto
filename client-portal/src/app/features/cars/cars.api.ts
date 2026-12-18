import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_BASE } from '@app/core/api/api-config';
import { ApiResponse, Paged, pageMetaOf } from '@app/core/api/api-response';
import { fetchAll } from '@app/core/api/fetch-all';
import { StatCardData } from '@app/core/models/dashboard.models';
import { Car, CarDraft } from '@app/features/cars/cars.data';
import { TableRequest } from '@app/shared/ui/data-table/data-table';

const URL = `${API_BASE}/cars`;

/** Talks to the cars endpoints and unwraps the API's `{ data, meta }` envelope. */
@Injectable({ providedIn: 'root' })
export class CarsApi {
  private readonly http = inject(HttpClient);

  /** One page, with the table's search text and status filter applied by the server. */
  list(request: TableRequest): Observable<Paged<Car>> {
    let params = new HttpParams().set('page', request.page).set('limit', request.pageSize);
    if (request.q) {
      params = params.set('q', request.q);
    }
    if (request.filter !== 'All') {
      params = params.set('status', request.filter);
    }
    return this.http.get<ApiResponse<Car[]>>(URL, { params }).pipe(
      map((response) => {
        const items = response.data ?? [];
        return { items, meta: pageMetaOf(response.meta, items.length) };
      }),
    );
  }

  /** Every car, fetched page by page (for the CSV export). */
  all(): Observable<Car[]> {
    return fetchAll<Car>(this.http, URL);
  }

  stats(): Observable<StatCardData[]> {
    return this.http
      .get<ApiResponse<StatCardData[]>>(`${URL}/stats`)
      .pipe(map((response) => response.data ?? []));
  }

  create(draft: CarDraft): Observable<Car> {
    return this.http
      .post<ApiResponse<Car>>(URL, draft)
      .pipe(map((response) => response.data as Car));
  }

  update(id: string, draft: CarDraft): Observable<Car> {
    return this.http
      .patch<ApiResponse<Car>>(`${URL}/${id}`, draft)
      .pipe(map((response) => response.data as Car));
  }

  remove(id: string): Observable<void> {
    return this.http.delete(`${URL}/${id}`).pipe(map(() => undefined));
  }
}
