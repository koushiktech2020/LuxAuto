import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_BASE } from '@app/core/api/api-config';
import { ApiResponse, Paged, pageMetaOf } from '@app/core/api/api-response';
import { fetchAll } from '@app/core/api/fetch-all';
import { StatCardData } from '@app/core/models/dashboard.models';
import { Transaction } from '@app/features/transactions/transactions.data';
import { TableRequest } from '@app/shared/ui/data-table/data-table';

const URL = `${API_BASE}/transactions`;

/** Talks to the transactions endpoints. The ledger is read-only here: payments are not edited by hand. */
@Injectable({ providedIn: 'root' })
export class TransactionsApi {
  private readonly http = inject(HttpClient);

  /** One page, with the search text and status filter applied by the server. */
  list(request: TableRequest): Observable<Paged<Transaction>> {
    let params = new HttpParams().set('page', request.page).set('limit', request.pageSize);
    if (request.q) {
      params = params.set('q', request.q);
    }
    if (request.filter !== 'All') {
      params = params.set('status', request.filter);
    }
    return this.http.get<ApiResponse<Transaction[]>>(URL, { params }).pipe(
      map((response) => {
        const items = response.data ?? [];
        return { items, meta: pageMetaOf(response.meta, items.length) };
      }),
    );
  }

  /** Every transaction (for the CSV export). */
  all(): Observable<Transaction[]> {
    return fetchAll<Transaction>(this.http, URL);
  }

  stats(): Observable<StatCardData[]> {
    return this.http
      .get<ApiResponse<StatCardData[]>>(`${URL}/stats`)
      .pipe(map((response) => response.data ?? []));
  }
}
