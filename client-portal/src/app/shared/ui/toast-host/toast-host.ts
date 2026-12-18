import { Component, inject } from '@angular/core';
import { ToastService, ToastType } from '@app/core/services/toast';
import { Icon } from '@app/shared/icons/icon';
import { IconName } from '@app/shared/icons/icons';

const ICONS: Record<ToastType, IconName> = {
  success: 'check',
  info: 'info',
  warning: 'alert',
  error: 'close',
};

@Component({
  selector: 'app-toast-host',
  imports: [Icon],
  template: `
    <div class="stack" aria-live="polite">
      @for (message of toast.messages(); track message.id) {
        <div
          animate.leave="leave"
          [class]="'toast ' + message.type"
          [attr.role]="message.type === 'error' ? 'alert' : 'status'"
          (mouseenter)="toast.pause(message.id)"
          (mouseleave)="toast.resume(message.id)"
        >
          <span class="badge"
            ><app-icon [name]="icon(message.type)" [size]="16" [strokeWidth]="2.4"
          /></span>
          <div class="body">
            @if (message.title) {
              <strong>{{ message.title }}</strong>
            }
            <span class="text">{{ message.text }}</span>
          </div>
          <button
            type="button"
            class="close"
            aria-label="Dismiss"
            (click)="toast.dismiss(message.id)"
          >
            <app-icon name="close" [size]="14" />
          </button>
          <span class="bar" [style.animation-duration.ms]="message.duration"></span>
        </div>
      }
    </div>
  `,
  styles: `
    .stack {
      position: fixed;
      right: 24px;
      bottom: 24px;
      z-index: 60;
      display: grid;
      gap: 10px;
      width: min(380px, calc(100vw - 32px));
      pointer-events: none;
    }
    .toast {
      --tone: var(--success);
      position: relative;
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 12px 12px 14px 14px;
      overflow: hidden;
      border: 1px solid var(--border-strong);
      border-radius: 14px;
      background: var(--tooltip-bg);
      box-shadow: var(--shadow);
      font-size: 0.84rem;
      pointer-events: auto;
      animation: enter 0.28s cubic-bezier(0.2, 0.9, 0.3, 1.2);

      &.info {
        --tone: var(--info);
      }
      &.warning {
        --tone: var(--warning);
      }
      &.error {
        --tone: var(--danger);
      }
    }
    .toast::before {
      content: '';
      position: absolute;
      inset: 0 auto 0 0;
      width: 3px;
      background: var(--tone);
    }
    .badge {
      display: grid;
      flex: none;
      place-items: center;
      width: 30px;
      height: 30px;
      border-radius: 50%;
      background: color-mix(in srgb, var(--tone) 16%, transparent);
      color: var(--tone);
    }
    .body {
      display: grid;
      flex: 1;
      gap: 2px;
      min-width: 0;
      padding-top: 5px;
      line-height: 1.4;
    }
    strong {
      font-weight: 600;
    }
    .text {
      color: var(--text);
    }
    strong + .text {
      font-size: 0.8rem;
      color: var(--text-muted);
    }
    .close {
      display: grid;
      flex: none;
      place-items: center;
      width: 24px;
      height: 24px;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: var(--text-muted);
      transition:
        color 0.2s,
        background 0.2s;

      &:hover {
        color: var(--text);
        background: var(--surface-hover);
      }
    }
    .bar {
      position: absolute;
      inset: auto 0 0 0;
      height: 3px;
      background: var(--tone);
      opacity: 0.55;
      transform-origin: left;
      animation: countdown linear forwards;
    }
    .toast:hover .bar {
      animation-play-state: paused;
    }
    .leave {
      animation: leave 0.2s ease-in forwards;
    }
    @keyframes enter {
      from {
        opacity: 0;
        transform: translateX(24px) scale(0.96);
      }
    }
    @keyframes leave {
      to {
        opacity: 0;
        transform: translateX(24px) scale(0.96);
      }
    }
    @keyframes countdown {
      to {
        transform: scaleX(0);
      }
    }
    @media (max-width: 520px) {
      .stack {
        right: 16px;
        bottom: 16px;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .toast,
      .leave {
        animation: none;
      }
    }
  `,
})
export class ToastHost {
  protected readonly toast = inject(ToastService);

  protected icon(type: ToastType): IconName {
    return ICONS[type];
  }
}
