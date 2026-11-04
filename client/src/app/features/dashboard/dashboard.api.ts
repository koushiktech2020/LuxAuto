import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_BASE } from '@app/core/api/api-config';
import { ApiResponse } from '@app/core/api/api-response';
import { DashboardOverview, GrowthPeriod, UserGrowth } from '@app/core/models/dashboard.models';

const URL = `${API_BASE}/dashboard`;

/** Talks to the dashboard endpoints and unwraps the API's `{ data, meta }` envelope. */
@Injectable({ providedIn: 'root' })
export class DashboardApi {
  private readonly http = inject(HttpClient);

  /** The cards and every chart, in one round trip; the growth chart starts on `period`. */
  overview(period: GrowthPeriod): Observable<DashboardOverview> {
    return this.http
      .get<ApiResponse<DashboardOverview>>(URL, { params: new HttpParams().set('period', period) })
      .pipe(map((response) => response.data as DashboardOverview));
  }

  /** Just the growth chart, when its period changes. */
  userGrowth(period: GrowthPeriod): Observable<UserGrowth> {
    return this.http
      .get<ApiResponse<UserGrowth>>(`${URL}/user-growth`, {
        params: new HttpParams().set('period', period),
      })
      .pipe(map((response) => response.data as UserGrowth));
  }
}
