import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map } from 'rxjs';
import { API_BASE } from '@app/core/api/api-config';
import { ApiResponse, Paged, pageMetaOf } from '@app/core/api/api-response';
import { fetchAll } from '@app/core/api/fetch-all';
import { StatCardData } from '@app/core/models/dashboard.models';
import { Car } from '@app/features/cars/cars.data';
import {
  CarChoice,
  CustomerChoice,
  Order,
  OrderDraft,
  OrderInsights,
} from '@app/features/orders/orders.data';
import { TableRequest } from '@app/shared/ui/data-table/data-table';

const URL = `${API_BASE}/orders`;

/** Talks to the orders endpoints (and the user and car lists the order form picks from). */
@Injectable({ providedIn: 'root' })
export class OrdersApi {
  private readonly http = inject(HttpClient);

  /** One page, with the search text and status filter applied by the server. */
  list(request: TableRequest): Observable<Paged<Order>> {
    let params = new HttpParams().set('page', request.page).set('limit', request.pageSize);
    if (request.q) {
      params = params.set('q', request.q);
    }
    if (request.filter !== 'All') {
      params = params.set('status', request.filter);
    }
    return this.http.get<ApiResponse<Order[]>>(URL, { params }).pipe(
      map((response) => {
        const items = response.data ?? [];
        return { items, meta: pageMetaOf(response.meta, items.length) };
      }),
    );
  }

  /** Every order (for the CSV export). */
  all(): Observable<Order[]> {
    return fetchAll<Order>(this.http, URL);
  }

  stats(): Observable<StatCardData[]> {
    return this.http
      .get<ApiResponse<StatCardData[]>>(`${URL}/stats`)
      .pipe(map((response) => response.data ?? []));
  }

  /** "Sales by channel" and "Payment method": each one's share of the live orders. */
  insights(): Observable<OrderInsights> {
    return this.http
      .get<ApiResponse<OrderInsights>>(`${URL}/insights`)
      .pipe(map((response) => response.data ?? { salesByChannel: [], paymentMix: [] }));
  }

  create(draft: OrderDraft): Observable<Order> {
    return this.http
      .post<ApiResponse<Order>>(URL, draft)
      .pipe(map((response) => response.data as Order));
  }

  /** Only the fields that changed: re-sending the customer or car would refresh their saved names. */
  update(id: string, changes: Partial<OrderDraft>): Observable<Order> {
    return this.http
      .patch<ApiResponse<Order>>(`${URL}/${id}`, changes)
      .pipe(map((response) => response.data as Order));
  }

  remove(id: string): Observable<void> {
    return this.http.delete(`${URL}/${id}`).pipe(map(() => undefined));
  }

  /** The customers and the sellable cars the order form offers. */
  choices(): Observable<{ customers: CustomerChoice[]; cars: CarChoice[] }> {
    return forkJoin({
      customers: fetchAll<CustomerChoice>(this.http, `${API_BASE}/users`, {
        sort: 'name',
        order: 'asc',
      }),
      cars: fetchAll<Car>(this.http, `${API_BASE}/cars`, { sort: 'name', order: 'asc' }),
    }).pipe(
      map(({ customers, cars }) => ({
        customers: customers.map(({ id, name, email, role }) => ({ id, name, email, role })),
        // A sold car or one in the workshop cannot be put on a new order.
        cars: cars
          .filter((car) => car.status === 'Available' || car.status === 'Reserved')
          .map((car) => ({ id: car.id, label: `${car.brand} ${car.name}`, price: car.price })),
      })),
    );
  }
}
