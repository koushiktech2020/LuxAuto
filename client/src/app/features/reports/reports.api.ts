import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, from, map, switchMap, throwError } from 'rxjs';
import { API_BASE } from '@app/core/api/api-config';
import { ApiResponse, Paged, pageMetaOf } from '@app/core/api/api-response';
import { StatCardData } from '@app/core/models/dashboard.models';
import {
  Report,
  ReportFormat,
  ScheduleDraft,
  ScheduledReport,
} from '@app/features/reports/reports.data';
import { TableRequest } from '@app/shared/ui/data-table/data-table';

const URL = `${API_BASE}/reports`;

/** A generated report file, ready to save. */
export interface ReportFile {
  filename: string;
  blob: Blob;
}

/** The file name the server suggests in `Content-Disposition: attachment; filename="…"`. */
function filenameIn(header: string | null): string | null {
  return /filename="?([^";]+)"?/i.exec(header ?? '')?.[1] ?? null;
}

/**
 * A failed download answers with a Blob, because the request asked for a file. The server's
 * explanation is still JSON inside it, so read it back into an ordinary error.
 */
function readableError(error: unknown): Observable<never> {
  if (!(error instanceof HttpErrorResponse) || !(error.error instanceof Blob)) {
    return throwError(() => error);
  }
  return from(error.error.text()).pipe(
    switchMap((text) => {
      let body: unknown = null;
      try {
        body = JSON.parse(text);
      } catch {
        // Not JSON (a proxy's error page, say): the caller falls back to its own wording.
      }
      return throwError(
        () =>
          new HttpErrorResponse({
            error: body,
            headers: error.headers,
            status: error.status,
            statusText: error.statusText,
            url: error.url ?? undefined,
          }),
      );
    }),
  );
}

/** Talks to the report endpoints and unwraps the API's `{ data, meta }` envelope. */
@Injectable({ providedIn: 'root' })
export class ReportsApi {
  private readonly http = inject(HttpClient);

  /** Every report that can be generated. */
  list(): Observable<Report[]> {
    return this.http.get<ApiResponse<Report[]>>(URL).pipe(map((response) => response.data ?? []));
  }

  stats(): Observable<StatCardData[]> {
    return this.http
      .get<ApiResponse<StatCardData[]>>(`${URL}/stats`)
      .pipe(map((response) => response.data ?? []));
  }

  /** Builds the report on the server (which records the run) and answers with the file. */
  download(report: Report, format: ReportFormat): Observable<ReportFile> {
    return this.http
      .get(`${URL}/${report.id}/download`, {
        params: { format },
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((response) => ({
          blob: response.body as Blob,
          filename:
            filenameIn(response.headers.get('Content-Disposition')) ??
            `${report.key}-report.${format.toLowerCase()}`,
        })),
        catchError(readableError),
      );
  }

  /** One page of schedules, with the search text and status filter applied by the server. */
  schedules(request: TableRequest): Observable<Paged<ScheduledReport>> {
    let params = new HttpParams().set('page', request.page).set('limit', request.pageSize);
    if (request.q) {
      params = params.set('q', request.q);
    }
    if (request.filter !== 'All') {
      params = params.set('status', request.filter);
    }
    return this.http.get<ApiResponse<ScheduledReport[]>>(`${URL}/schedules`, { params }).pipe(
      map((response) => {
        const items = response.data ?? [];
        return { items, meta: pageMetaOf(response.meta, items.length) };
      }),
    );
  }

  createSchedule(draft: ScheduleDraft): Observable<ScheduledReport> {
    return this.http
      .post<ApiResponse<ScheduledReport>>(`${URL}/schedules`, draft)
      .pipe(map((response) => response.data as ScheduledReport));
  }

  /** Only the fields that changed. */
  updateSchedule(id: string, changes: Partial<ScheduleDraft>): Observable<ScheduledReport> {
    return this.http
      .patch<ApiResponse<ScheduledReport>>(`${URL}/schedules/${id}`, changes)
      .pipe(map((response) => response.data as ScheduledReport));
  }

  removeSchedule(id: string): Observable<void> {
    return this.http.delete(`${URL}/schedules/${id}`).pipe(map(() => undefined));
  }
}
