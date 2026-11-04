import { Component, input } from '@angular/core';

/** Card with a title and an optional actions slot: `<button panel-actions>…</button>`. */
@Component({
  selector: 'app-panel',
  // `title="…"` on <app-panel> would otherwise also show as a native browser tooltip.
  host: { class: 'surface', '[attr.title]': 'null' },
  templateUrl: './panel.html',
  styleUrl: './panel.scss',
})
export class Panel {
  readonly title = input.required<string>();
}
