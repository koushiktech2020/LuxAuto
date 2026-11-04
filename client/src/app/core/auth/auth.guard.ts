import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ALL_NAV } from '@app/core/data/navigation';
import { ModuleKey } from '@app/core/auth/auth.models';
import { AuthService } from '@app/core/auth/auth.service';

/** Where to send someone who is signed in but has no business on the page they asked for. */
function firstAllowedPath(auth: AuthService): string {
  // Settings is every team member's own profile page, so there is always somewhere to land.
  return ALL_NAV.find((item) => !item.module || auth.can(item.module))?.path ?? 'settings';
}

/** Pages behind the sign-in: anyone else goes to /login and comes back afterwards. */
export const authGuard: CanActivateFn = (_route, state) => {
  if (inject(AuthService).isSignedIn()) {
    return true;
  }
  const returnUrl = state.url && state.url !== '/' ? state.url : undefined;
  return inject(Router).createUrlTree(['/login'], { queryParams: returnUrl ? { returnUrl } : {} });
};

/** The login page itself: pointless for someone already signed in. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isSignedIn() ? inject(Router).createUrlTree(['/', firstAllowedPath(auth)]) : true;
};

/** A page that belongs to one module of the permission matrix. */
export const moduleGuard =
  (module: ModuleKey): CanActivateFn =>
  () => {
    const auth = inject(AuthService);
    return auth.can(module) ? true : inject(Router).createUrlTree(['/', firstAllowedPath(auth)]);
  };
