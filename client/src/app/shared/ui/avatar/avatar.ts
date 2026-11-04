import { Component, computed, input } from '@angular/core';

/** Initials in a colour derived from the name, so the same person always looks the same. */
@Component({
  selector: 'app-avatar',
  host: {
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
    '[style.font-size.px]': 'size() * 0.38',
    '[style.background]': 'background()',
    'aria-hidden': 'true',
  },
  template: `{{ initials() }}`,
  styles: `
    :host {
      display: inline-grid;
      flex: none;
      place-items: center;
      border-radius: 50%;
      color: #fff;
      font-weight: 500;
      letter-spacing: 0.02em;
    }
  `,
})
export class Avatar {
  readonly name = input.required<string>();
  readonly size = input(32);

  protected readonly initials = computed(() =>
    this.name()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join(''),
  );

  protected readonly background = computed(() => {
    let hash = 0;
    for (const char of this.name()) {
      hash = (hash * 31 + char.charCodeAt(0)) % 360;
    }
    return `linear-gradient(135deg, hsl(${hash} 55% 50%), hsl(${(hash + 40) % 360} 55% 38%))`;
  });
}
