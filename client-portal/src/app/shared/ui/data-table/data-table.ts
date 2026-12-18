import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { Icon } from '@app/shared/icons/icon';
import { Avatar } from '@app/shared/ui/avatar/avatar';
import { Badge, BadgeTone } from '@app/shared/ui/badge/badge';
import { Panel } from '@app/shared/ui/panel/panel';
import { Segmented, SegmentedOption } from '@app/shared/ui/segmented/segmented';
import { timeAgo } from '@app/shared/utils/date';

export type ColumnType =
  | 'text'
  | 'muted'
  | 'title'
  | 'user'
  | 'currency'
  | 'number'
  | 'status'
  /** An ISO date from the API, shown as "26 Oct 2026". */
  | 'date'
  /** An ISO date from the API with its time, shown as "26 Oct 2026, 09:00". */
  | 'datetime'
  /** An ISO date from the API, shown as "5 min ago" (the full date on hover). */
  | 'relative';

export interface TableColumn<T> {
  key: keyof T & string;
  label: string;
  type?: ColumnType;
  /** Second line under the value (`title` and `user` columns). */
  subKey?: keyof T & string;
  align?: 'end';
}

/** What the table is currently showing, reported to a server-driven page so it can fetch it. */
export interface TableRequest {
  /** 1-based, as the API counts pages. */
  page: number;
  pageSize: number;
  /** The search text, trimmed ("" when empty). */
  q: string;
  /** The selected filter chip; "All" when none. */
  filter: string;
}

/** How long to wait after the last keystroke before asking the server (ms). */
const SEARCH_DEBOUNCE_MS = 300;

/**
 * Generic table card with optional search, status filter chips and pagination.
 * The row type is inferred from `rows`, so `columns` keys are checked at compile time.
 *
 * Two ways to use it:
 * - **Local** (default): give it every row; it searches, filters and pages them itself.
 * - **Server-driven**: also pass `[total]`. `rows` is then just the current page, the table never
 *   filters or slices, and it reports what it wants through `(requestChange)` (on start and
 *   whenever the page, search or filter changes) for the page to fetch. Call `reset()` to put
 *   the search, filter and page back to the start.
 */
@Component({
  selector: 'app-data-table',
  imports: [Panel, Segmented, Icon, Avatar, Badge, CurrencyPipe, DecimalPipe, DatePipe],
  templateUrl: './data-table.html',
  styleUrl: './data-table.scss',
})
export class DataTable<T extends object> {
  readonly title = input.required<string>();
  readonly rows = input.required<readonly T[]>();
  readonly columns = input.required<readonly TableColumn<T>[]>();
  /** Columns the (local) search box looks at. No keys = no search box, unless `searchable`. */
  readonly searchKeys = input<readonly (keyof T & string)[]>([]);
  /** Shows the search box in server-driven mode, where the server does the matching. */
  readonly searchable = input(false);
  /** Column whose distinct values become filter chips (local mode). */
  readonly filterKey = input<(keyof T & string) | null>(null);
  /** The filter chips to show, when they cannot be worked out from `rows` (server-driven mode). */
  readonly filterValues = input<readonly string[] | null>(null);
  /** Value -> badge colour for `status` columns. */
  readonly tones = input<Record<string, BadgeTone>>({});
  readonly pageSize = input(8);
  /** Adds a pencil button to every row; clicking it emits the row through `edit`. */
  readonly editable = input(false);
  readonly edit = output<T>();
  /** Adds a trash button to every row; clicking it emits the row through `remove`. */
  readonly deletable = input(false);
  readonly remove = output<T>();
  /** Rows for which the edit and delete buttons are disabled (e.g. built-in records). */
  readonly rowLocked = input<(row: T) => boolean>(() => false);
  /** Shown as the tooltip of a disabled button. */
  readonly lockedTitle = input('This row cannot be changed');

  /** Server-driven mode: how many rows match in all, across every page. */
  readonly total = input<number | null>(null);
  /** Dims the rows while the page is being fetched. */
  readonly loading = input(false);
  readonly requestChange = output<TableRequest>();

  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** The header's global search opens a page with `?q=term`, which pre-fills the box. */
  private readonly urlQuery = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(map((params) => params.get('q') ?? '')),
    { initialValue: '' },
  );

  protected readonly remote = computed(() => this.total() !== null);

  /** What is typed in the box. */
  protected readonly query = linkedSignal(() => this.urlQuery());
  /** The search the table acts on: the typed text, after a short pause when the server does the work. */
  private readonly applied = linkedSignal(() => this.urlQuery());
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly term = computed(() => (this.remote() ? this.applied() : this.query()));
  protected readonly filter = signal('All');

  protected readonly showSearch = computed(() => this.searchKeys().length > 0 || this.searchable());
  protected readonly showFilter = computed(() => !!this.filterKey() || !!this.filterValues());

  protected readonly filterOptions = computed<SegmentedOption<string>[]>(() => {
    const given = this.filterValues();
    const key = this.filterKey();
    if (!given && !key) {
      return [];
    }
    const values = given ?? [
      ...new Set(this.rows().map((row) => this.text(row, key as string & keyof T))),
    ];
    return ['All', ...values].map((value) => ({ value, label: value }));
  });

  /** Local mode: the rows that pass the filter chip and the search box. */
  protected readonly filtered = computed(() => {
    if (this.remote()) {
      return this.rows();
    }
    const key = this.filterKey();
    const filter = this.filter();
    const query = this.query().trim().toLowerCase();
    const searchKeys = this.searchKeys();

    return this.rows().filter((row) => {
      const matchesFilter = !key || filter === 'All' || this.text(row, key) === filter;
      const matchesQuery =
        !query || searchKeys.some((k) => this.text(row, k).toLowerCase().includes(query));
      return matchesFilter && matchesQuery;
    });
  });

  /** How many rows there are in all, over every page. */
  protected readonly count = computed(() => this.total() ?? this.filtered().length);

  protected readonly pageCount = computed(() =>
    Math.max(1, Math.ceil(this.count() / this.pageSize())),
  );

  /**
   * Jumps back to the first page whenever the search or filter changes, and steps back
   * to the last page if rows were removed from under it.
   */
  protected readonly page = linkedSignal<
    { query: string; filter: string; pageCount: number },
    number
  >({
    source: () => ({ query: this.term(), filter: this.filter(), pageCount: this.pageCount() }),
    computation: (source, previous) =>
      previous && previous.source.query === source.query && previous.source.filter === source.filter
        ? Math.min(previous.value, source.pageCount - 1)
        : 0,
  });

  protected readonly pageRows = computed(() => {
    if (this.remote()) {
      return this.rows();
    }
    const start = this.page() * this.pageSize();
    return this.filtered().slice(start, start + this.pageSize());
  });

  protected readonly range = computed(() => {
    const total = this.count();
    const start = total === 0 ? 0 : this.page() * this.pageSize() + 1;
    const shown = this.remote() ? this.rows().length : this.pageSize();
    return { start, end: Math.min(total, Math.max(0, start + shown - 1)), total };
  });

  constructor() {
    // Server-driven pages learn what to fetch from here: once at the start, then on every change.
    effect(() => {
      if (!this.remote()) {
        return;
      }
      const request: TableRequest = {
        page: this.page() + 1,
        pageSize: this.pageSize(),
        q: this.term().trim(),
        filter: this.filter(),
      };
      untracked(() => this.requestChange.emit(request));
    });

    this.destroyRef.onDestroy(() => clearTimeout(this.searchTimer));
  }

  /** Called as the user types. A server-driven table waits for a pause before it asks the server. */
  protected onSearch(value: string): void {
    this.query.set(value);
    if (!this.remote()) {
      return;
    }
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.applied.set(value), SEARCH_DEBOUNCE_MS);
  }

  /** Back to the start: no search text, no filter, first page (and no `?q=` left in the address). */
  reset(): void {
    clearTimeout(this.searchTimer);
    this.query.set('');
    this.applied.set('');
    this.filter.set('All');
    this.page.set(0);
    if (this.urlQuery()) {
      void this.router.navigate([], {
        queryParams: { q: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  protected text(row: T, key: keyof T & string): string {
    return String(row[key] ?? '');
  }

  protected ago(value: string): string {
    return timeAgo(value);
  }

  protected num(row: T, key: keyof T & string): number {
    return Number(row[key]);
  }

  protected tone(row: T, key: keyof T & string): BadgeTone {
    return this.tones()[this.text(row, key)] ?? 'neutral';
  }

  protected move(step: number): void {
    this.page.update((page) => Math.min(Math.max(page + step, 0), this.pageCount() - 1));
  }
}
