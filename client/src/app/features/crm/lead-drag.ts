import { NewLead } from '@app/features/crm/crm.data';

/** Where a dragged lead would land: a stage and a position among that stage's other cards. */
export interface DropTarget {
  stage: string;
  index: number;
}

export interface DragCallbacks {
  board(): HTMLElement | undefined;
  /** False while a dialog is open, so a drag cannot start behind it. */
  allowed(): boolean;
  /** Called once the drag really begins; returns where the lead currently sits. */
  start(entry: NewLead, height: number): DropTarget;
  /** The placeholder moved to a new spot. */
  move(target: DropTarget): void;
  /** The lead was released over `target`. */
  drop(entry: NewLead, target: DropTarget): void;
  /** The drag ended with nothing changed. */
  cancel(): void;
  /** Runs `fn` once the view has re-rendered. */
  afterRender(fn: () => void): void;
}

/** A mouse drag starts after the pointer has moved this far (px). */
export const MOUSE_SLOP = 5;
/** A touch drag starts after holding still this long (ms), so normal scrolling still works. */
export const HOLD_MS = 220;
export const TOUCH_SLOP = 8;
/** How close to an edge (px) the pointer must be to scroll, and the fastest scroll step. */
export const EDGE = 70;
export const MAX_STEP = 18;
export const SETTLE_MS = 240;
export const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

export const reducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

interface Pending {
  entry: NewLead;
  card: HTMLElement;
  startX: number;
  startY: number;
  touch: boolean;
  timer?: number;
}

interface Active {
  entry: NewLead;
  ghost: HTMLElement;
  offsetX: number;
  offsetY: number;
  x: number;
  y: number;
  origin: DropTarget;
  target: DropTarget;
  frame?: number;
  settling: boolean;
}

/**
 * Pointer-based drag and drop for the pipeline cards. The card under the pointer is cloned into
 * a floating "ghost" that follows it; the real card is swapped for a dashed placeholder showing
 * where it would land, and on release the ghost glides into that placeholder.
 */
export class LeadDrag {
  private pending: Pending | null = null;
  private active: Active | null = null;
  private lastX = 0;
  private lastY = 0;

  constructor(private readonly cb: DragCallbacks) {}

  pointerDown(event: PointerEvent, entry: NewLead): void {
    if (event.button !== 0 || this.pending || this.active || !this.cb.allowed()) {
      return;
    }
    // The edit and delete buttons stay plain buttons.
    if ((event.target as HTMLElement).closest('button')) {
      return;
    }
    const touch = event.pointerType === 'touch';
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    this.pending = {
      entry,
      card: event.currentTarget as HTMLElement,
      startX: event.clientX,
      startY: event.clientY,
      touch,
      timer: touch ? window.setTimeout(() => this.begin(), HOLD_MS) : undefined,
    };
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onCancel);
    window.addEventListener('keydown', this.onKey);
  }

  destroy(): void {
    this.stopListening();
    this.active?.ghost.remove();
    this.active = null;
    this.restorePage();
  }

  private readonly onMove = (event: PointerEvent): void => {
    this.lastX = event.clientX;
    this.lastY = event.clientY;

    if (this.pending && !this.active) {
      const distance = Math.hypot(
        event.clientX - this.pending.startX,
        event.clientY - this.pending.startY,
      );
      if (this.pending.touch) {
        if (distance > TOUCH_SLOP) {
          this.dropPending(); // the finger is scrolling, not dragging
        }
      } else if (distance > MOUSE_SLOP) {
        this.begin();
      }
      return;
    }
    if (this.active && !this.active.settling) {
      this.active.x = event.clientX;
      this.active.y = event.clientY;
      this.placeGhost();
      this.retarget();
    }
  };

  private readonly onUp = (): void => {
    if (this.active) {
      this.settle(true, this.active.target);
    } else {
      this.dropPending();
      this.stopListening();
    }
  };

  private readonly onCancel = (): void => {
    if (this.active) {
      this.settle(false, this.active.origin);
    } else {
      this.dropPending();
      this.stopListening();
    }
  };

  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && this.active && !this.active.settling) {
      this.settle(false, this.active.origin);
    }
  };

  /** While a card is held, a touch must not also scroll the page. */
  private readonly blockScroll = (event: TouchEvent): void => {
    if (this.active) {
      event.preventDefault();
    }
  };

  private begin(): void {
    const pending = this.pending;
    if (!pending || this.active) {
      return;
    }
    window.clearTimeout(pending.timer);
    this.pending = null;

    const rect = pending.card.getBoundingClientRect();
    const ghost = pending.card.cloneNode(true) as HTMLElement;
    ghost.removeAttribute('style');
    ghost.style.cssText = [
      'position:fixed',
      'left:0',
      'top:0',
      'margin:0',
      `width:${rect.width}px`,
      'z-index:1000',
      'pointer-events:none',
      'border-color:var(--accent)',
      'box-shadow:var(--shadow)',
      'cursor:grabbing',
      reducedMotion() ? '' : 'transition:scale 0.16s ease,rotate 0.16s ease',
    ].join(';');
    ghost.style.translate = `${rect.left}px ${rect.top}px`;
    document.body.append(ghost);
    // One frame later, so the lift (a slight tilt and zoom) is animated rather than instant.
    requestAnimationFrame(() => {
      if (!reducedMotion()) {
        ghost.style.scale = '1.03';
        ghost.style.rotate = '2deg';
      }
    });

    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'grabbing';
    window.addEventListener('touchmove', this.blockScroll, { passive: false });

    const origin = this.cb.start(pending.entry, rect.height);
    this.active = {
      entry: pending.entry,
      ghost,
      offsetX: pending.startX - rect.left,
      offsetY: pending.startY - rect.top,
      x: this.lastX,
      y: this.lastY,
      origin,
      target: origin,
      settling: false,
    };
    this.placeGhost();
    this.active.frame = requestAnimationFrame(this.autoScroll);
  }

  private placeGhost(): void {
    const active = this.active;
    if (active) {
      active.ghost.style.translate = `${active.x - active.offsetX}px ${active.y - active.offsetY}px`;
    }
  }

  /** Works out which column the pointer is over and where among its cards it would drop. */
  private retarget(): void {
    const active = this.active;
    const board = this.cb.board();
    if (!active || !board) {
      return;
    }
    let column: HTMLElement | undefined;
    let nearest = Infinity;
    for (const candidate of Array.from(board.querySelectorAll<HTMLElement>('.column'))) {
      const rect = candidate.getBoundingClientRect();
      const gap = active.x < rect.left ? rect.left - active.x : Math.max(0, active.x - rect.right);
      if (gap < nearest) {
        nearest = gap;
        column = candidate;
      }
    }
    const stage = column?.dataset['stage'];
    if (!column || !stage) {
      return;
    }
    const cards = Array.from(column.querySelectorAll<HTMLElement>('li.lead'));
    const index = cards.filter((card) => {
      const rect = card.getBoundingClientRect();
      return rect.top + rect.height / 2 < active.y;
    }).length;

    if (stage !== active.target.stage || index !== active.target.index) {
      active.target = { stage, index };
      this.cb.move(active.target);
    }
  }

  /** Scrolls the page (and the board sideways) while a card is held near an edge. */
  private readonly autoScroll = (): void => {
    const active = this.active;
    const board = this.cb.board();
    if (!active || active.settling || !board) {
      return;
    }
    const scroller = this.verticalScroller(board, active.target.stage);
    const before = [scroller.scrollTop, board.scrollLeft];

    const view = scroller.getBoundingClientRect();
    const step = (distance: number) => Math.ceil(MAX_STEP * ((EDGE - distance) / EDGE));
    if (active.y - view.top < EDGE) {
      scroller.scrollTop -= step(Math.max(0, active.y - view.top));
    } else if (view.bottom - active.y < EDGE) {
      scroller.scrollTop += step(Math.max(0, view.bottom - active.y));
    }
    const across = board.getBoundingClientRect();
    if (active.x - across.left < EDGE) {
      board.scrollLeft -= step(Math.max(0, active.x - across.left));
    } else if (across.right - active.x < EDGE) {
      board.scrollLeft += step(Math.max(0, across.right - active.x));
    }

    if (before[0] !== scroller.scrollTop || before[1] !== board.scrollLeft) {
      this.retarget();
    }
    active.frame = requestAnimationFrame(this.autoScroll);
  };

  /** The list of the column the card is over, or the page when that list does not scroll. */
  private verticalScroller(from: HTMLElement, stage: string): HTMLElement {
    const column = Array.from(from.querySelectorAll<HTMLElement>('.column')).find(
      (candidate) => candidate.dataset['stage'] === stage,
    );
    const list = column?.querySelector<HTMLElement>('ul');
    if (list && list.scrollHeight > list.clientHeight) {
      return list;
    }
    for (let el = from.parentElement; el; el = el.parentElement) {
      const overflow = getComputedStyle(el).overflowY;
      if ((overflow === 'auto' || overflow === 'scroll') && el.scrollHeight > el.clientHeight) {
        return el;
      }
    }
    return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
  }

  /**
   * Ends the drag. The ghost first glides into the placeholder at `target` (the lead's old spot
   * when cancelling), and only then is the move applied, so the swap is invisible.
   */
  private settle(commit: boolean, target: DropTarget): void {
    const active = this.active;
    if (!active || active.settling) {
      return;
    }
    active.settling = true;
    if (active.frame) {
      cancelAnimationFrame(active.frame);
    }
    window.removeEventListener('touchmove', this.blockScroll);
    this.stopListening();

    const glide = () => {
      const slot = this.cb.board()?.querySelector<HTMLElement>('li.slot');
      const done = () => {
        if (commit) {
          this.cb.drop(active.entry, target);
        } else {
          this.cb.cancel();
        }
        this.active = null;
        this.restorePage();
        this.cb.afterRender(() => active.ghost.remove());
      };
      if (!slot || reducedMotion()) {
        done();
        return;
      }
      // A sliding placeholder would report a position it has not reached yet.
      slot.getAnimations().forEach((animation) => animation.cancel());
      const rect = slot.getBoundingClientRect();
      const { ghost } = active;
      ghost.style.transition = [
        `translate ${SETTLE_MS}ms ${EASE}`,
        `scale ${SETTLE_MS}ms ${EASE}`,
        `rotate ${SETTLE_MS}ms ${EASE}`,
        `box-shadow ${SETTLE_MS}ms ease`,
      ].join(',');
      ghost.style.translate = `${rect.left}px ${rect.top}px`;
      ghost.style.scale = '1';
      ghost.style.rotate = '0deg';
      ghost.style.boxShadow = 'none';
      window.setTimeout(done, SETTLE_MS);
    };

    if (target.stage !== active.target.stage || target.index !== active.target.index) {
      active.target = target;
      this.cb.move(target);
      this.cb.afterRender(glide);
    } else {
      glide();
    }
  }

  private dropPending(): void {
    if (this.pending) {
      window.clearTimeout(this.pending.timer);
      this.pending = null;
    }
    if (!this.active) {
      this.stopListening();
    }
  }

  private stopListening(): void {
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onCancel);
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('touchmove', this.blockScroll);
  }

  private restorePage(): void {
    document.body.style.userSelect = '';
    document.body.style.cursor = '';
  }
}

/**
 * FLIP animation for the cards: after every render, each card that ended up somewhere new
 * slides there from where it was, instead of jumping.
 */
export class FlipAnimator {
  private layouts = new WeakMap<Element, { x: number; y: number }>();

  reset(): void {
    this.layouts = new WeakMap();
  }

  run(board: HTMLElement): void {
    const origin = board.getBoundingClientRect();
    const motion = !reducedMotion();

    const slide = (el: HTMLElement, place: (rect: DOMRect) => { x: number; y: number }) => {
      const running = el.getAnimations();
      const visual = place(el.getBoundingClientRect());
      running.forEach((animation) => animation.cancel());
      const now = place(el.getBoundingClientRect());
      const first = running.length ? visual : this.layouts.get(el);
      this.layouts.set(el, now);

      if (motion && first && (Math.abs(first.x - now.x) > 1 || Math.abs(first.y - now.y) > 1)) {
        el.animate(
          [{ translate: `${first.x - now.x}px ${first.y - now.y}px` }, { translate: '0 0' }],
          { duration: 220, easing: EASE },
        );
      }
    };

    // Columns are measured from the board's own corner, so page scrolling does not count as movement.
    for (const column of Array.from(board.querySelectorAll<HTMLElement>('.column, .column-slot'))) {
      slide(column, (rect) => ({
        x: rect.left - origin.left + board.scrollLeft,
        y: rect.top - origin.top,
      }));
    }
    // Cards are measured from their own column, which may itself be sliding. Each column
    // scrolls on its own, so that offset is added back as well.
    for (const el of Array.from(board.querySelectorAll<HTMLElement>('li.lead, li.slot'))) {
      const column = el.closest('.column')?.getBoundingClientRect() ?? origin;
      const list = el.parentElement;
      slide(el, (rect) => ({
        x: rect.left - column.left,
        y: rect.top - column.top + (list?.scrollTop ?? 0),
      }));
    }
  }
}
