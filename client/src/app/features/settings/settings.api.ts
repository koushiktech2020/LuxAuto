import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_BASE } from '@app/core/api/api-config';
import { ApiResponse } from '@app/core/api/api-response';
import { AppSettings, SettingsChanges } from '@app/features/settings/settings.data';

const URL = `${API_BASE}/settings`;

/** Talks to the settings endpoint and unwraps the API's `{ data, meta }` envelope. */
@Injectable({ providedIn: 'root' })
export class SettingsApi {
  private readonly http = inject(HttpClient);

  get(): Observable<AppSettings> {
    return this.http
      .get<ApiResponse<AppSettings>>(URL)
      .pipe(map((response) => response.data as AppSettings));
  }

  /** Saves the given changes and answers with the settings as they are now. */
  update(changes: SettingsChanges): Observable<AppSettings> {
    return this.http
      .patch<ApiResponse<AppSettings>>(URL, changes)
      .pipe(map((response) => response.data as AppSettings));
  }
}
