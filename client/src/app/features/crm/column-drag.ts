import {
  EASE,
  EDGE,
  HOLD_MS,
  MAX_STEP,
  MOUSE_SLOP,
  SETTLE_MS,
  TOUCH_SLOP,
  reducedMotion,
} from '@app/features/crm/lead-drag';

export interface ColumnDragCallbacks {
  board(): HTMLElement | undefined;
  /** False while a dialog is open or a card is being dragged. */
  allowed(): boolean;
  /** Called once the drag really begins; returns the column's position among the other columns. */
  start(stage: string): number;
  /** The placeholder moved to a new position among the other columns. */
  move(index: number): void;
  /** The column was released at `index` (counted among the other columns). */
  drop(stage: string, index: number): void;
  /** The drag ended with nothing changed. */
  cancel(): void;
  /** Runs `fn` once the view has re-rendered. */
  afterRender(fn: () => void): void;
}

interface Pending {
  stage: string;
  column: HTMLElement;
  startX: number;
  startY: number;
  touch: boolean;
  timer?: number;
}

interface Active {
  stage: string;
  ghost: HTMLElement;
  offsetX: number;
  /** The column only travels sideways, so the ghost keeps its original height on screen. */
  top: number;
  x: number;
  origin: number;
  target: number;
  frame?: number;
  settling: boolean;
}

/**
 * Pointer-based drag and drop for the pipeline columns, grabbed by their header. Works like the
 * card drag: the column is cloned into a floating "ghost", the real one is swapped for a dashed
 * placeholder showing where it would land, and on release the ghost glides into that placeholder.
 */
export class ColumnDrag {
  private pending: Pending | null = null;
  private active: Active | null = null;
  private lastX = 0;

  constructor(private readonly cb: ColumnDragCallbacks) {}

  pointerDown(event: PointerEvent, stage: string): void {
    if (event.button !== 0 || this.pending || this.active || !this.cb.allowed()) {
      return;
    }
    const column = (event.currentTarget as HTMLElement).closest<HTMLElement>('.column');
    if (!column || (event.target as HTMLElement).closest('button')) {
      return;
    }
    const touch = event.pointerType === 'touch';
    this.lastX = event.clientX;
    this.pending = {
      stage,
      column,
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

  /** While a column is held, a touch must not also scroll the page. */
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

    const rect = pending.column.getBoundingClientRect();
    const ghost = pending.column.cloneNode(true) as HTMLElement;
    ghost.removeAttribute('style');
    ghost.classList.remove('over');
    ghost.style.cssText = [
      'position:fixed',
      'left:0',
      'top:0',
      'margin:0',
      `width:${rect.width}px`,
      `height:${rect.height}px`,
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
        ghost.style.scale = '1.02';
        ghost.style.rotate = '1.5deg';
      }
    });

    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'grabbing';
    window.addEventListener('touchmove', this.blockScroll, { passive: false });

    const origin = this.cb.start(pending.stage);
    this.active = {
      stage: pending.stage,
      ghost,
      offsetX: pending.startX - rect.left,
      top: rect.top,
      x: this.lastX,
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
      active.ghost.style.translate = `${active.x - active.offsetX}px ${active.top}px`;
    }
  }

  /** Counts the other columns whose middle lies left of the pointer: that is the drop position. */
  private retarget(): void {
    const active = this.active;
    const board = this.cb.board();
    if (!active || !board) {
      return;
    }
    // The held column is swapped for a placeholder, so only the other columns match `.column`.
    const index = Array.from(board.querySelectorAll<HTMLElement>('.column')).filter((column) => {
      const rect = column.getBoundingClientRect();
      return rect.left + rect.width / 2 < active.x;
    }).length;

    if (index !== active.target) {
      active.target = index;
      this.cb.move(index);
    }
  }

  /** Scrolls the board sideways while a column is held near its left or right edge. */
  private readonly autoScroll = (): void => {
    const active = this.active;
    const board = this.cb.board();
    if (!active || active.settling || !board) {
      return;
    }
    const before = board.scrollLeft;
    const view = board.getBoundingClientRect();
    const step = (distance: number) => Math.ceil(MAX_STEP * ((EDGE - distance) / EDGE));
    if (active.x - view.left < EDGE) {
      board.scrollLeft -= step(Math.max(0, active.x - view.left));
    } else if (view.right - active.x < EDGE) {
      board.scrollLeft += step(Math.max(0, view.right - active.x));
    }
    if (before !== board.scrollLeft) {
      this.retarget();
    }
    active.frame = requestAnimationFrame(this.autoScroll);
  };

  /**
   * Ends the drag. The ghost first glides into the placeholder at `target` (the column's old
   * spot when cancelling), and only then is the move applied, so the swap is invisible.
   */
  private settle(commit: boolean, target: number): void {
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
      const slot = this.cb.board()?.querySelector<HTMLElement>('.column-slot');
      const done = () => {
        if (commit) {
          this.cb.drop(active.stage, target);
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

    if (target !== active.target) {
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
