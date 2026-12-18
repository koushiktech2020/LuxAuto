import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { ALL_NAV } from '@app/core/data/navigation';
import { Session } from '@app/core/services/session';
import { ConfirmDialog } from '@app/shared/ui/confirm-dialog/confirm-dialog';
import { ToastHost } from '@app/shared/ui/toast-host/toast-host';
import { Header } from '@app/layout/header/header';
import { Sidebar } from '@app/layout/sidebar/sidebar';

/** Layout route: sidebar + header around every admin page. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, Sidebar, Header, ConfirmDialog, ToastHost],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  private readonly router = inject(Router);
  protected readonly session = inject(Session);

  protected readonly collapsed = signal(false);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  /** Header title follows the active menu item. */
  protected readonly title = computed(() => {
    const segment = this.url().split(/[?#]/)[0].split('/')[1];
    return ALL_NAV.find((item) => item.path === segment)?.label ?? 'Dashboard';
  });
}
