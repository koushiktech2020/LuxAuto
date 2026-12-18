import { Injectable, signal } from '@angular/core';

export type ToastType = 'success' | 'info' | 'warning' | 'error';

export interface ToastOptions {
  /** Bold first line above the message. */
  title?: string;
  type?: ToastType;
  /** How long it stays, in ms. Errors stay a little longer by default. */
  duration?: number;
}

export interface ToastMessage {
  id: number;
  text: string;
  title?: string;
  type: ToastType;
  duration: number;
}

const DEFAULT_DURATION_MS = 3500;
const ERROR_DURATION_MS = 5500;
/** Older toasts are dropped once this many are on screen. */
const MAX_VISIBLE = 4;

interface Timer {
  handle: ReturnType<typeof setTimeout>;
  remaining: number;
  startedAt: number;
}

/** Fire-and-forget confirmation messages, rendered by <app-toast-host>. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 0;
  private readonly timers = new Map<number, Timer>();

  readonly messages = signal<readonly ToastMessage[]>([]);

  show(text: string, options: ToastOptions = {}): number {
    const type = options.type ?? 'success';
    const id = this.nextId++;
    const duration =
      options.duration ?? (type === 'error' ? ERROR_DURATION_MS : DEFAULT_DURATION_MS);

    this.messages.update((list) =>
      [...list, { id, text, title: options.title, type, duration }].slice(-MAX_VISIBLE),
    );
    this.startTimer(id, duration);
    this.dropOrphanTimers();
    return id;
  }

  success(text: string, options: Omit<ToastOptions, 'type'> = {}): number {
    return this.show(text, { ...options, type: 'success' });
  }

  info(text: string, options: Omit<ToastOptions, 'type'> = {}): number {
    return this.show(text, { ...options, type: 'info' });
  }

  warning(text: string, options: Omit<ToastOptions, 'type'> = {}): number {
    return this.show(text, { ...options, type: 'warning' });
  }

  error(text: string, options: Omit<ToastOptions, 'type'> = {}): number {
    return this.show(text, { ...options, type: 'error' });
  }

  dismiss(id: number): void {
    this.clearTimer(id);
    this.messages.update((list) => list.filter((message) => message.id !== id));
  }

  /** Hovering a toast freezes its countdown so there is time to read it. */
  pause(id: number): void {
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer.handle);
      timer.remaining -= Date.now() - timer.startedAt;
    }
  }

  resume(id: number): void {
    const timer = this.timers.get(id);
    if (timer) {
      this.startTimer(id, Math.max(timer.remaining, 800));
    }
  }

  private startTimer(id: number, ms: number): void {
    this.timers.set(id, {
      handle: setTimeout(() => this.dismiss(id), ms),
      remaining: ms,
      startedAt: Date.now(),
    });
  }

  private clearTimer(id: number): void {
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer.handle);
      this.timers.delete(id);
    }
  }

  /** Toasts pushed out by MAX_VISIBLE must not keep a pending timer. */
  private dropOrphanTimers(): void {
    const visible = new Set(this.messages().map((message) => message.id));
    for (const id of this.timers.keys()) {
      if (!visible.has(id)) {
        this.clearTimer(id);
      }
    }
  }
}
