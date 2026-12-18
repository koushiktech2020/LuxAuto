import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '@app/core/auth/auth.service';

/** Owns the logout flow: ask for confirmation first, then end the session and leave the admin area. */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  /** Drives the confirmation dialog. */
  readonly logoutPending = signal(false);

  requestLogout(): void {
    this.logoutPending.set(true);
  }

  cancelLogout(): void {
    this.logoutPending.set(false);
  }

  confirmLogout(): void {
    this.logoutPending.set(false);
    this.auth.logout().subscribe(() => void this.router.navigateByUrl('/signed-out'));
  }
}
