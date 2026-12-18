import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '@app/core/auth/auth.service';
import { MAIN_NAV, SETTINGS_NAV } from '@app/core/data/navigation';
import { NavItem } from '@app/core/models/dashboard.models';
import { Session } from '@app/core/services/session';
import { Icon } from '@app/shared/icons/icon';

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive, Icon],
  host: { '[class.collapsed]': 'collapsed()' },
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.scss',
})
export class Sidebar {
  readonly collapsed = input(false);
  readonly toggle = output<void>();

  protected readonly session = inject(Session);
  private readonly auth = inject(AuthService);

  /** Menu entries the signed-in role is allowed to open. */
  private allowed(items: readonly NavItem[]): NavItem[] {
    return items.filter((item) => !item.module || this.auth.can(item.module));
  }

  protected readonly mainNav = computed(() => this.allowed(MAIN_NAV));
  protected readonly settingsNav = computed(() => this.allowed(SETTINGS_NAV));
}
