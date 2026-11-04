import { Component, ElementRef, inject, input, output, signal } from '@angular/core';
import { Icon } from '@app/shared/icons/icon';
import { IconName } from '@app/shared/icons/icons';

export interface MenuAction<T extends string> {
  id: T;
  label: string;
  icon: IconName;
}

/**
 * Three-dot button with a dropdown of actions, for a panel's header slot:
 * `<app-chart-menu panel-actions [actions]="actions" (selected)="onAction($event)" />`.
 */
@Component({
  selector: 'app-chart-menu',
  imports: [Icon],
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'close()',
  },
  templateUrl: './chart-menu.html',
  styleUrl: './chart-menu.scss',
})
export class ChartMenu<T extends string> {
  readonly label = input('Chart options');
  readonly actions = input.required<readonly MenuAction<T>[]>();
  readonly selected = output<T>();

  protected readonly open = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected toggle(): void {
    this.open.update((open) => !open);
  }

  protected close(): void {
    this.open.set(false);
  }

  protected choose(action: MenuAction<T>): void {
    this.close();
    this.selected.emit(action.id);
  }

  /** Clicking anywhere outside the menu closes it. */
  protected onDocumentClick(event: MouseEvent): void {
    if (!this.host.nativeElement.contains(event.target as Node)) {
      this.close();
    }
  }
}
