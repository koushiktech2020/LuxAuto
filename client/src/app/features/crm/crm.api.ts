import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_BASE } from '@app/core/api/api-config';
import { ApiResponse } from '@app/core/api/api-response';
import { fetchAll } from '@app/core/api/fetch-all';
import { StatCardData } from '@app/core/models/dashboard.models';
import { Car } from '@app/features/cars/cars.data';
import { CarSuggestion, Lead, LeadDraft, Stage } from '@app/features/crm/crm.data';

const URL = `${API_BASE}/crm`;

/** Talks to the CRM endpoints and unwraps the API's `{ data, meta }` envelope. */
@Injectable({ providedIn: 'root' })
export class CrmApi {
  private readonly http = inject(HttpClient);

  /** Every column with its leads in order: the whole board in one request. */
  board(): Observable<Stage[]> {
    return this.http
      .get<ApiResponse<Stage[]>>(`${URL}/board`)
      .pipe(map((response) => response.data ?? []));
  }

  stats(): Observable<StatCardData[]> {
    return this.http
      .get<ApiResponse<StatCardData[]>>(`${URL}/stats`)
      .pipe(map((response) => response.data ?? []));
  }

  /** A new lead; it lands on top of its column. A null follow-up date is simply left out. */
  createLead(draft: LeadDraft): Observable<Lead> {
    const { followUpAt, ...rest } = draft;
    const body = followUpAt ? { ...rest, followUpAt } : rest;
    return this.http
      .post<ApiResponse<Lead>>(`${URL}/leads`, body)
      .pipe(map((response) => response.data as Lead));
  }

  /** Only the fields that changed. Changing `stageId` here puts the lead on top of that column. */
  updateLead(id: string, changes: Partial<LeadDraft>): Observable<Lead> {
    return this.http
      .patch<ApiResponse<Lead>>(`${URL}/leads/${id}`, changes)
      .pipe(map((response) => response.data as Lead));
  }

  /**
   * Drag and drop: puts the lead into a column at an exact place among that column's other
   * leads (0 = top). The server renumbers the column, so the order shown is the order kept.
   */
  moveLead(id: string, stageId: string, index: number): Observable<Lead> {
    return this.http
      .patch<ApiResponse<Lead>>(`${URL}/leads/${id}/move`, { stageId, index })
      .pipe(map((response) => response.data as Lead));
  }

  removeLead(id: string): Observable<void> {
    return this.http.delete(`${URL}/leads/${id}`).pipe(map(() => undefined));
  }

  /** Saves the left-to-right order of the columns; every stage must be listed once. */
  reorderStages(stageIds: readonly string[]): Observable<void> {
    return this.http.put(`${URL}/stages/order`, { stageIds }).pipe(map(() => undefined));
  }

  /** Cars worth suggesting in the form (anything not already sold), with their asking prices. */
  carSuggestions(): Observable<CarSuggestion[]> {
    return fetchAll<Car>(this.http, `${API_BASE}/cars`, { sort: 'name', order: 'asc' }).pipe(
      map((cars) =>
        cars
          .filter((car) => car.status !== 'Sold')
          .map((car) => ({ label: `${car.brand} ${car.name}`, price: car.price })),
      ),
    );
  }
}
