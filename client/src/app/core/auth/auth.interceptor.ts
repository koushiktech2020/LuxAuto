import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { API_BASE } from '@app/core/api/api-config';
import { AuthService } from '@app/core/auth/auth.service';

/** Sign-in calls carry no token and must not trigger a refresh when they answer 401. */
const OPEN_ENDPOINTS = ['/auth/login', '/auth/refresh', '/auth/logout'].map((p) => API_BASE + p);

/**
 * Adds the access token to API calls. When the server answers 401 (the 15-minute token ran out)
 * it refreshes once and repeats the call, so the user never notices. If the refresh itself is
 * refused the session is over and they are sent to the login page.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const isApi = request.url.startsWith(API_BASE);
  if (!isApi || OPEN_ENDPOINTS.some((url) => request.url.startsWith(url))) {
    return next(request);
  }

  const auth = inject(AuthService);
  const router = inject(Router);
  const withToken = (token: string | null) =>
    token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;

  return next(withToken(auth.token())).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
        return throwError(() => error);
      }
      return auth.refresh().pipe(
        // Only the refresh is guarded here: errors from the repeated call go to the caller as usual.
        catchError(() => {
          void router.navigate(['/login'], { queryParams: { returnUrl: router.url } });
          return throwError(() => error);
        }),
        switchMap((token) => next(withToken(token))),
      );
    }),
  );
};
