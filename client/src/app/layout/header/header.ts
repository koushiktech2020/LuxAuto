import { Component, DestroyRef, ElementRef, computed, inject, input, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, map, of, timer } from 'rxjs';
import { AppNotification } from '@app/core/models/dashboard.models';
import { AuthService } from '@app/core/auth/auth.service';
import { NotificationService } from '@app/core/services/notifications';
import { Session } from '@app/core/services/session';
import { Icon } from '@app/shared/icons/icon';
import { Avatar } from '@app/shared/ui/avatar/avatar';
import { ThemeToggle } from '@app/shared/ui/theme-toggle/theme-toggle';
import { timeAgo } from '@app/shared/utils/date';
import {
  GlobalSearchApi,
  MIN_SEARCH_LENGTH,
  SearchResult,
  searchPages,
} from '@app/layout/header/global-search';

type MenuName = 'search' | 'notifications' | 'profile';

/** How long to wait after the last keystroke before searching (ms). */
const SEARCH_DEBOUNCE_MS = 250;
/** How often the bell looks for new notifications (ms). */
const NOTIFICATION_POLL_MS = 60_000;

@Component({
  selector: 'app-header',
  imports: [Icon, Avatar, RouterLink, ThemeToggle],
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'closeMenu()',
  },
  templateUrl: './header.html',
  styleUrl: './header.scss',
})
export class Header {
  readonly title = input.required<string>();

  protected readonly notifications = inject(NotificationService);
  private readonly session = inject(Session);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly searchApi = inject(GlobalSearchApi);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly query = signal('');
  protected readonly openMenu = signal<MenuName | null>(null);

  /** Who is signed in, for the avatar and the account menu. */
  protected readonly admin = computed(() => {
    const profile = this.auth.admin();
    return {
      name: profile?.fullName ?? '',
      email: profile?.email ?? '',
      role: profile?.role.name ?? '',
    };
  });

  /** The search text once typing has paused. */
  private readonly term = toSignal(
    toObservable(this.query).pipe(
      debounceTime(SEARCH_DEBOUNCE_MS),
      map((value) => value.trim()),
      distinctUntilChanged(),
    ),
    { initialValue: '' },
  );

  /** Cars, orders, users... the server found for the paused text. */
  private readonly found = rxResource({
    params: () => (this.term().length >= MIN_SEARCH_LENGTH ? this.term() : undefined),
    // A failed search simply finds nothing; the pages are still offered.
    stream: ({ params }) => this.searchApi.records(params).pipe(catchError(() => of([]))),
  });

  /** True from the first keystroke until the answer for the typed text has arrived. */
  protected readonly searching = computed(() => {
    const typed = this.query().trim();
    return typed.length >= MIN_SEARCH_LENGTH && (this.term() !== typed || this.found.isLoading());
  });

  protected readonly results = computed<SearchResult[]>(() => {
    const typed = this.query().trim();
    const pages = searchPages(typed, (item) => !item.module || this.auth.can(item.module));
    const records =
      this.found.hasValue() && this.term() === typed ? (this.found.value() ?? []) : [];
    return [...pages, ...records];
  });

  constructor() {
    // The bell fills in as soon as the header appears, then keeps an eye out for new ones.
    this.notifications.load();
    timer(NOTIFICATION_POLL_MS, NOTIFICATION_POLL_MS)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.notifications.load());
    // Signing out removes the header; the next member must not see this one's notifications.
    inject(DestroyRef).onDestroy(() => this.notifications.reset());
  }

  protected onSearchInput(value: string): void {
    this.query.set(value);
    this.openMenu.set('search');
  }

  protected onSearchFocus(): void {
    if (this.query().trim()) {
      this.openMenu.set('search');
    }
  }

  /** Enter jumps to the best (first) match. */
  protected onSearch(event: Event): void {
    event.preventDefault();
    const [first] = this.results();
    if (first) {
      this.openResult(first);
    } else if (this.query().trim()) {
      this.openMenu.set('search');
    }
  }

  protected openResult(result: SearchResult): void {
    void this.router.navigate([result.path], {
      queryParams: result.query ? { q: result.query } : {},
    });
    this.query.set('');
    this.closeMenu();
  }

  protected toggleMenu(menu: MenuName): void {
    this.openMenu.update((current) => (current === menu ? null : menu));
  }

  protected closeMenu(): void {
    this.openMenu.set(null);
  }

  /** Clicking anywhere outside the header closes the open dropdown. */
  protected onDocumentClick(event: MouseEvent): void {
    if (!this.host.nativeElement.contains(event.target as Node)) {
      this.closeMenu();
    }
  }

  protected ago(createdAt: string): string {
    return timeAgo(createdAt);
  }

  protected read(notification: AppNotification): void {
    this.notifications.markRead(notification.id);
  }

  protected logout(): void {
    this.closeMenu();
    this.session.requestLogout();
  }
}
