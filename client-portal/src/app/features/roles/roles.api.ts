import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_BASE } from '@app/core/api/api-config';
import { ApiResponse } from '@app/core/api/api-response';
import { StatCardData } from '@app/core/models/dashboard.models';
import { Access, ModuleDef, ModuleKey, Role, RoleDraft } from '@app/features/roles/roles.data';

const URL = `${API_BASE}/roles`;

/** Every role, and the matrix rows (in display order) they are measured against. */
export interface RoleList {
  roles: Role[];
  modules: ModuleDef[];
}

/** The fields of a role to change; `access` may name just the modules that changed. */
export type RoleChanges = Partial<Omit<RoleDraft, 'access'>> & {
  access?: Partial<Record<ModuleKey, Access>>;
};

/** Talks to the role endpoints and unwraps the API's `{ data, meta }` envelope. */
@Injectable({ providedIn: 'root' })
export class RolesApi {
  private readonly http = inject(HttpClient);

  list(): Observable<RoleList> {
    return this.http.get<ApiResponse<Role[]>>(URL).pipe(
      map((response) => ({
        roles: response.data ?? [],
        modules: (response.meta['modules'] as ModuleDef[] | undefined) ?? [],
      })),
    );
  }

  stats(): Observable<StatCardData[]> {
    return this.http
      .get<ApiResponse<StatCardData[]>>(`${URL}/stats`)
      .pipe(map((response) => response.data ?? []));
  }

  create(draft: RoleDraft): Observable<Role> {
    return this.http
      .post<ApiResponse<Role>>(URL, draft)
      .pipe(map((response) => response.data as Role));
  }

  /** Only the fields that changed; `access` may name just the modules that changed. */
  update(id: string, changes: RoleChanges): Observable<Role> {
    return this.http
      .patch<ApiResponse<Role>>(`${URL}/${id}`, changes)
      .pipe(map((response) => response.data as Role));
  }

  remove(id: string): Observable<void> {
    return this.http.delete(`${URL}/${id}`).pipe(map(() => undefined));
  }
}
