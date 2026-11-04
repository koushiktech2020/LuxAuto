import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { API_BASE } from '@app/core/api/api-config';
import { ApiResponse } from '@app/core/api/api-response';
import { AppNotification } from '@app/core/models/dashboard.models';

const URL = `${API_BASE}/notifications`;

/** How many of the newest notifications the bell lists. */
const LIMIT = 20;

/**
 * The signed-in member's notifications. They are loaded when the header appears and read again
 * now and then; a change is shown at once and then sent to the server, which is told again
 * (by reloading) if it refuses.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly http = inject(HttpClient);

  readonly items = signal<readonly AppNotification[]>([]);
  /** Unread notifications in total, which can be more than the ones listed. */
  readonly unreadCount = signal(0);

  /** Reads the newest notifications. A failure keeps what is shown: the bell is not essential. */
  load(): void {
    this.http
      .get<ApiResponse<AppNotification[]>>(URL, {
        params: new HttpParams().set('limit', LIMIT),
      })
      .subscribe({
        next: (response) => {
          this.items.set(response.data ?? []);
          const unread = response.meta['unread'];
          this.unreadCount.set(
            typeof unread === 'number' ? unread : (response.data ?? []).filter((n) => !n.read).length,
          );
        },
        error: () => undefined,
      });
  }

  /** Forgets everything, so the next member to sign in does not see this one's. */
  reset(): void {
    this.items.set([]);
    this.unreadCount.set(0);
  }

  markRead(id: string): void {
    const target = this.items().find((n) => n.id === id);
    if (!target || target.read) {
      return;
    }
    this.items.update((list) => list.map((n) => (n.id === id ? { ...n, read: true } : n)));
    this.unreadCount.update((count) => Math.max(0, count - 1));
    this.http.patch(`${URL}/${id}/read`, {}).subscribe({ error: () => this.load() });
  }

  markAllRead(): void {
    this.items.update((list) => list.map((n) => ({ ...n, read: true })));
    this.unreadCount.set(0);
    this.http.post(`${URL}/read-all`, {}).subscribe({ error: () => this.load() });
  }
}
