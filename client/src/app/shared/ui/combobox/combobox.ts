import {
  Component,
  ElementRef,
  booleanAttribute,
  computed,
  forwardRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Icon } from '@app/shared/icons/icon';

export interface ComboOption {
  value: string;
  /** Small muted text on the right, e.g. a role or a price. */
  hint?: string;
}

/** Plain strings as options, for lists that have no hints. */
export function toOptions(values: readonly string[]): ComboOption[] {
  return values.map((value) => ({ value }));
}

interface TextPart {
  text: string;
  match: boolean;
}

let nextId = 0;

/**
 * Text input with a searchable, styled suggestion list (a themed replacement for <datalist>).
 * The value is whatever is typed, so it also accepts text that is not in the list.
 * With `selectOnly` it behaves like a <select>: no typing, the value is always one of the options.
 * Works with `formControlName` / `[formControl]`.
 */
@Component({
  selector: 'app-combobox',
  imports: [Icon],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => Combobox), multi: true }],
  host: {
    '[class.select-only]': 'selectOnly()',
    '(document:click)': 'onDocumentClick($event)',
  },
  templateUrl: './combobox.html',
  styleUrl: './combobox.scss',
})
export class Combobox implements ControlValueAccessor {
  readonly options = input.required<readonly ComboOption[]>();
  readonly placeholder = input('');
  readonly label = input('');
  readonly selectOnly = input(false, { transform: booleanAttribute });

  protected readonly uid = `combo-${nextId++}`;
  protected readonly value = signal('');
  protected readonly open = signal(false);
  protected readonly active = signal(-1);
  protected readonly disabled = signal(false);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  /** Everything when the box is empty or holds an exact option; otherwise the matches. */
  protected readonly filtered = computed(() => {
    const query = this.value().trim().toLowerCase();
    const options = this.options();
    if (
      this.selectOnly() ||
      !query ||
      options.some((option) => option.value.toLowerCase() === query)
    ) {
      return options;
    }
    return options.filter((option) =>
      `${option.value} ${option.hint ?? ''}`.toLowerCase().includes(query),
    );
  });

  writeValue(value: string | null): void {
    this.value.set(value ?? '');
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  protected onInput(value: string): void {
    this.value.set(value);
    this.onChange(value);
    this.open.set(true);
    // Highlight the exact match when there is one, otherwise the first suggestion.
    const typed = value.trim().toLowerCase();
    const options = this.filtered();
    const exact = options.findIndex((option) => option.value.toLowerCase() === typed);
    this.active.set(exact >= 0 ? exact : options.length ? 0 : -1);
  }

  protected onFocus(): void {
    if (!this.selectOnly()) {
      this.open.set(true);
    }
  }

  /** A select-only box has nothing to type, so clicking it opens and closes the list. */
  protected onInputClick(): void {
    if (this.selectOnly()) {
      this.toggle();
    }
  }

  private openList(): void {
    if (this.selectOnly()) {
      this.active.set(this.options().findIndex((option) => option.value === this.value()));
    }
    this.open.set(true);
  }

  protected onBlur(): void {
    this.open.set(false);
    this.onTouched();
  }

  protected toggle(): void {
    if (this.open()) {
      this.open.set(false);
    } else {
      this.openList();
      this.host.nativeElement.querySelector('input')?.focus();
    }
  }

  /** Empties the box and shows every suggestion again. */
  protected clear(): void {
    this.value.set('');
    this.onChange('');
    this.active.set(-1);
    this.open.set(true);
    this.host.nativeElement.querySelector('input')?.focus();
  }

  protected select(option: ComboOption): void {
    this.value.set(option.value);
    this.onChange(option.value);
    this.open.set(false);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const count = this.filtered().length;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault();
        if (!this.open()) {
          this.openList();
          break;
        }
        if (count) {
          const step = event.key === 'ArrowDown' ? 1 : -1;
          this.active.update((index) => (index + step + count) % count);
          this.scrollActiveIntoView();
        }
        break;
      }
      case ' ':
        if (this.selectOnly()) {
          event.preventDefault();
          if (this.open()) {
            this.selectActive();
          } else {
            this.openList();
          }
        }
        break;
      case 'Enter': {
        if (this.selectOnly() && !this.open()) {
          // Opens the list instead of submitting the surrounding form.
          event.preventDefault();
          this.openList();
          break;
        }
        const option = this.open() ? this.filtered()[this.active()] : undefined;
        if (option) {
          // Picks the highlighted suggestion instead of submitting the form.
          event.preventDefault();
          this.select(option);
        }
        break;
      }
      case 'Escape':
        if (this.open()) {
          // Closes the list only; a second Escape closes the surrounding dialog.
          event.preventDefault();
          event.stopPropagation();
          this.open.set(false);
        }
        break;
    }
  }

  /** Clicking outside closes the list (blur already covers keyboard users). */
  protected onDocumentClick(event: MouseEvent): void {
    if (!this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }

  private selectActive(): void {
    const option = this.filtered()[this.active()];
    if (option) {
      this.select(option);
    }
  }

  /** Splits a label around the typed text so the match can be highlighted. */
  protected parts(text: string): TextPart[] {
    const query = this.selectOnly() ? '' : this.value().trim().toLowerCase();
    const at = query ? text.toLowerCase().indexOf(query) : -1;
    if (at < 0) {
      return [{ text, match: false }];
    }
    return [
      { text: text.slice(0, at), match: false },
      { text: text.slice(at, at + query.length), match: true },
      { text: text.slice(at + query.length), match: false },
    ].filter((part) => part.text);
  }

  private scrollActiveIntoView(): void {
    queueMicrotask(() =>
      this.host.nativeElement
        .querySelector(`#${this.uid}-opt-${this.active()}`)
        ?.scrollIntoView({ block: 'nearest' }),
    );
  }
}
