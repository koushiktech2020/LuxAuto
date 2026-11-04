import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import {
  Observable,
  catchError,
  finalize,
  firstValueFrom,
  map,
  of,
  shareReplay,
  tap,
  throwError,
} from 'rxjs';
import { API_BASE } from '@app/core/api/api-config';
import { Access, AdminProfile, ModuleKey, SessionResponse } from '@app/core/auth/auth.models';

const RANK: Record<Access, number> = { none: 0, view: 1, full: 2 };

/**
 * Owns the signed-in session.
 *
 * - The short-lived access token lives only in memory (never localStorage), so a script injected
 *   into the page cannot read it from storage.
 * - The long-lived refresh token is an HTTP-only cookie the browser keeps and JavaScript cannot
 *   see. On a page reload the access token is gone, so `restore()` trades the cookie for a new one.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  private accessToken: string | null = null;
  private refreshing: Observable<string> | null = null;

  /** The signed-in team member, or null when signed out. */
  readonly admin = signal<AdminProfile | null>(null);
  readonly isSignedIn = computed(() => this.admin() !== null);

  /** The token to send as `Authorization: Bearer ...`, if there is one. */
  token(): string | null {
    return this.accessToken;
  }

  /** Stores a freshly issued session. */
  adopt(session: Pick<SessionResponse, 'accessToken' | 'admin'>): void {
    this.accessToken = session.accessToken;
    this.admin.set(session.admin);
  }

  /** Shows a saved change to the signed-in member's own details (header, menus) straight away. */
  updateProfile(changes: Partial<Pick<AdminProfile, 'fullName' | 'email' | 'phone'>>): void {
    this.admin.update((admin) => (admin ? { ...admin, ...changes } : admin));
  }

  /** Forgets the session locally (the server side is ended by `logout()`). */
  clear(): void {
    this.accessToken = null;
    this.admin.set(null);
  }

  /** Whether the role allows `level` on `module`: `view` reads, `full` also changes things. */
  can(module: ModuleKey, level: Exclude<Access, 'none'> = 'view'): boolean {
    const granted = this.admin()?.access[module] ?? 'none';
    return RANK[granted] >= RANK[level];
  }

  login(email: string, password: string): Observable<AdminProfile> {
    return this.http
      .post<{ data: SessionResponse }>(`${API_BASE}/auth/login`, { email, password })
      .pipe(
        tap(({ data }) => this.adopt(data)),
        map(({ data }) => data.admin),
      );
  }

  /**
   * Called once before the app starts: if the refresh cookie is still valid the user is signed
   * straight back in, otherwise they simply stay signed out. Never rejects.
   */
  async restore(): Promise<void> {
    try {
      await firstValueFrom(this.refresh());
    } catch {
      // No cookie, or it expired: the guards will send the user to the login page.
    }
  }

  /**
   * Swaps the refresh cookie for a new access token. Refresh tokens work once (the server
   * revokes the whole session if one is replayed), so concurrent callers share one request.
   */
  refresh(): Observable<string> {
    this.refreshing ??= this.http
      .post<{ data: SessionResponse }>(`${API_BASE}/auth/refresh`, {})
      .pipe(
        tap(({ data }) => this.adopt(data)),
        map(({ data }) => data.accessToken),
        catchError((error: unknown) => {
          this.clear();
          return throwError(() => error);
        }),
        finalize(() => (this.refreshing = null)),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    return this.refreshing;
  }

  /** Ends the session on the server and here. Succeeds even if the server cannot be reached. */
  logout(): Observable<void> {
    return this.http.post(`${API_BASE}/auth/logout`, {}).pipe(
      catchError(() => of(null)),
      tap(() => this.clear()),
      map(() => undefined),
    );
  }

  /** Changes the password; the server ends every other session and returns a fresh one for this device. */
  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http
      .post<{ data: SessionResponse }>(`${API_BASE}/auth/change-password`, {
        currentPassword,
        newPassword,
      })
      .pipe(
        tap(({ data }) => this.adopt(data)),
        map(() => undefined),
      );
  }
}
